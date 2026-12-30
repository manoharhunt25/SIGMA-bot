// Witty Telegram group bot on Cloudflare Workers + Groq (free tiers).
// Replies only when @mentioned or when someone replies to one of its messages.
// Remembers the last few group messages (Cloudflare D1) so it understands the context.

import { buildPersona, isRoastingBot, setSpice, spiceOn, swearFor, hasSpice } from "./persona.js";
import { pickMemes, memesText, MEMES, MOOD_WORDS } from "./memes.js";
import { parseBatch, tagMemes, addMemes, listMemes, removeMeme, customMemes, builtInCount, MAX_BATCH } from "./meme-store.js";
import { MEMORY, SHOW } from "./memory.js";
import { PEOPLE, BOT_LABEL, roster, rosterText, mentioned, mentionedPeople, label, explainMentions } from "./people.js";
import { FORMAT, splitMode } from "./modes.js";
import { wornOut, isRepeat } from "./repeat.js";
import { EXAMPLES } from "./examples.js";
import { askLLM, callProvider, usageRow, PROVIDERS } from "./llm.js";
import { MEMBERS, istToday } from "./members.js";
import { parseCommand, naturalCommand, handleCommand } from "./commands.js";
import { LOOP, lessonsText, reviewAll } from "./loop.js";
import { OLD, memoryText } from "./oldchat.js";
import { importApi } from "./import.js";
import { REMINDERS } from "./reminders.js";
import { NOTES, notesText, learnAll, learnChat } from "./learn.js";
import { botName as identityName, moodToday } from "./identity.js";
import { wishFestivals, festivalNote, festivalsOf, writeWish, wishHtml } from "./festivals.js";
import { wishBirthdays, welcome } from "./greetings.js";
import { tg, COMMANDS } from "./telegram.js";
import { EVENTS } from "./events.js";
import { recordCalls, usageReport } from "./usage.js";
import { startMeter, count } from "./meter.js";
import { healthReport, DASHBOARD_HTML, chainModels } from "./health.js";
import { checkAndAlert, sendAlert } from "./alerts.js";
import { CHIME, chimeTask, isSkip } from "./chime.js";
import { refsText } from "./references.js";
import { humanize, bursts, typingPause, quickReaction, isLaugh, timeNote, claim } from "./human.js";
import { followUps } from "./followups.js";

const BIRTHDAY_CRON = "30 18 * * *";
const UPDATES = ["message", "message_reaction"]; // reactions only arrive if the bot is a group admin
const MINUTE_CRON = "* * * * *"; // reminders
// Cloudflare's free plan allows 10 ms of processor time per run, so the 10-minute jobs each get their own
// run: key = minute within every 10 minutes. Festival wishes stay on :00 so they go out at midnight sharp.
const TEN_MINUTE_JOBS = {
  0: ["festival wishes", (env) => wishFestivals(env)],
  3: ["learning", (env) => learnAll(env)],
  5: ["review", (env) => reviewAll(env)],
  7: ["people backfill", (env) => PEOPLE.backfill(env)],
  1: ["follow-ups", (env) => followUps(env)],
  8: ["old chat clean-up", (env) => OLD.purge(env)],
};
const TG = (token, method) => `https://api.telegram.org/bot${token}/${method}`;

// Compares a secret in constant time, so response timing reveals nothing about how much of it matched.
// Both sides are hashed first, so their lengths don't leak either. Fails closed when no secret is set.
const ENC = new TextEncoder();
async function secretOk(given, want) {
  if (!want || typeof given !== "string" || !given) return false;
  const [a, b] = await Promise.all([given, want].map((s) => crypto.subtle.digest("SHA-256", ENC.encode(s))));
  const x = new Uint8Array(a), y = new Uint8Array(b);
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}
// Dashboard page: no framing (clickjacking), no MIME sniffing, and the URL is never sent to other sites.
const PAGE_HEADERS = {
  "content-type": "text/html; charset=utf-8",
  "cache-control": "no-store",
  "x-frame-options": "DENY",
  "content-security-policy": "frame-ancestors 'none'; base-uri 'none'; form-action 'self'; object-src 'none'",
  "x-content-type-options": "nosniff",
  "referrer-policy": "no-referrer",
};

export default {
  // Both entry points are metered: Cloudflare usage and messages read, for the dashboard.
  async fetch(request, env, ctx) {
    const meter = startMeter(cleanEnv(env), ctx, "requests");
    try {
      return await app.fetch(request, meter.env, meter.ctx);
    } finally {
      meter.end();
    }
  },
  async scheduled(event, env, ctx) {
    const meter = startMeter(cleanEnv(env), ctx, "crons");
    try {
      await app.scheduled(event, meter.env, meter.ctx);
    } finally {
      meter.end();
    }
  },
};

const app = {
  async fetch(request, env, ctx) {
    setSpice(env.SPICE_WORDS);
    const url = new URL(request.url);

    // One-time setup: open https://<worker>/setup?key=<WEBHOOK_SECRET> in a browser.
    if (request.method === "GET" && url.pathname === "/setup") {
      if (!(await secretOk(url.searchParams.get("key"), env.WEBHOOK_SECRET))) {
        return new Response("Forbidden", { status: 403 });
      }
      const res = await fetch(TG(env.TELEGRAM_BOT_TOKEN, "setWebhook"), {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          url: `${url.origin}/webhook`,
          secret_token: env.WEBHOOK_SECRET,
          allowed_updates: UPDATES,
          drop_pending_updates: true,
        }),
      });
      // Show the commands in the bot's "/" menu (in groups and DMs).
      const menu = await Promise.all(
        [{ type: "all_group_chats" }, { type: "default" }].map((scope) => tg(env, "setMyCommands", { commands: COMMANDS, scope })),
      );
      const webhook = await res.json();
      return new Response(JSON.stringify({ webhook, commandsMenu: menu.every((m) => m.ok) }), {
        headers: { "content-type": "application/json" },
      });
    }

    if (request.method === "POST" && url.pathname === "/webhook") {
      // Only accept calls that really come from Telegram.
      if (!(await secretOk(request.headers.get("X-Telegram-Bot-Api-Secret-Token"), env.WEBHOOK_SECRET))) {
        return new Response("Forbidden", { status: 403 });
      }
      const update = await request.json().catch(() => null);
      // Answer Telegram immediately; do the slow AI call in the background.
      const received = Date.now();
      if (update) ctx.waitUntil(handleUpdate(update, env, received).catch((e) => console.error(e)));
      return new Response("ok");
    }

    // Health dashboard: the page itself holds no data; it asks /api/health with the dashboard key.
    if (request.method === "GET" && url.pathname === "/dashboard") {
      return new Response(DASHBOARD_HTML, { headers: PAGE_HEADERS });
    }
    if (url.pathname === "/api/health" || url.pathname === "/api/alert-test" || url.pathname === "/api/usage" || url.pathname.startsWith("/api/memes") || url.pathname === "/api/lab" || url.pathname === "/api/import") {
      const key = (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
      const want = env.DASHBOARD_KEY || env.WEBHOOK_SECRET;
      if (!(await secretOk(key, want))) return new Response("Forbidden", { status: 403 });
      if (url.pathname === "/api/alert-test") {
        if (request.method !== "POST") return new Response("Method not allowed", { status: 405 });
        if (!env.ALERT_CHAT_ID) return Response.json({ ok: false, error: "ALERT_CHAT_ID is not set" });
        const sent = await sendAlert(env, await healthReport(env, { light: true }), true);
        return Response.json({ ok: !!sent?.ok, error: sent?.ok ? null : sent?.description || "send failed" });
      }
      if (url.pathname.startsWith("/api/memes")) return memesApi(request, url, env);
      if (url.pathname === "/api/lab") return labApi(request, env);
      if (url.pathname === "/api/import") return importApi(request, env);
      if (url.pathname === "/api/usage") {
        // Light endpoint for the live quota widget (polled every 15 s while the dashboard is open).
        const report = await usageReport(env, chainModels(env));
        return new Response(JSON.stringify(report), { headers: { "content-type": "application/json", "cache-control": "no-store" } });
      }
      const report = await healthReport(env, { probe: url.searchParams.get("probe") === "1" });
      return new Response(JSON.stringify(report), { headers: { "content-type": "application/json", "cache-control": "no-store" } });
    }

    return new Response("Witty bot is running.");
  },

  // Crons (see wrangler.toml): health alerts every 10 min, birthday wishes at 00:00 IST.
  async scheduled(event, env, ctx) {
    if (event.cron === MINUTE_CRON) {
      ctx.waitUntil(REMINDERS.sendDue(env).catch((e) => console.error("reminders failed", e)));
      const job = TEN_MINUTE_JOBS[Math.floor((event.scheduledTime ?? Date.now()) / 60000) % 10];
      if (job) ctx.waitUntil(job[1](env).catch((e) => console.error(job[0] + " failed", e)));
      return;
    }
    if (event.cron !== BIRTHDAY_CRON) {
      ctx.waitUntil(checkAndAlert(env).catch((e) => console.error("alert check failed", e)));
      return;
    }
    // Every night: study the day's chat, then check its own replies. Works even when nobody reacts.
    ctx.waitUntil((async () => {
      await learnAll(env, { min: 10 }).catch((e) => console.error("nightly learning failed", e));
      await reviewAll(env, { nightly: true }).catch((e) => console.error("nightly review failed", e));
    })());
    ctx.waitUntil(REMINDERS.cleanUp(env.DB).catch((e) => console.error("reminder clean-up failed", e)));
    ctx.waitUntil(
      (async () => {
        const started = Date.now();
        const id = await EVENTS.start(env.DB, "birthday_run");
        let wished = 0;
        try {
          wished = await wishBirthdays(env);
          await EVENTS.finish(env.DB, id, { ok: true, totalMs: Date.now() - started, note: `${wished} wish(es)` });
        } catch (e) {
          console.error("birthday job failed", e);
          await EVENTS.finish(env.DB, id, { ok: false, totalMs: Date.now() - started, note: String(e).slice(0, 200) });
        }
      })(),
    );
  },
};

// Dashboard meme bank: GET list · POST /api/memes/tag {text} (AI preview) · POST {items} save · DELETE ?id=
// Model lab (dashboard key only): replays a real chat moment on several models side by side, to
// compare which one is funniest. POST { text: "start of a real message", models: ["groq:<model>", "gemini:<model>"] }.
async function labApi(request, env) {
  if (request.method !== "POST" || !env.DB) return Response.json({ error: "POST with a database" }, { status: 400 });
  const body = await request.json().catch(() => ({}));
  if (body.list) {
    // Which models each provider offers this key right now (free model names change often).
    const out = {};
    for (const [name, p] of Object.entries(PROVIDERS)) {
      const key = p.key(env);
      if (!key) continue;
      const r = await fetch(p.url.replace(/chat\/completions$/, "models"), { headers: { authorization: `Bearer ${key}` } }).catch(() => null);
      const j = r ? await r.json().catch(() => ({})) : {};
      out[name] = (j.data || []).map((m) => String(m.id).replace(/^models\//, "")).sort();
    }
    return Response.json(out);
  }
  // { announce: "text" }: the only lab call that posts, once, to the bot's group.
  if (body.announce) {
    const { results } = await env.DB.prepare("SELECT DISTINCT chat_id FROM messages WHERE chat_id < ?1").bind(0).all();
    if (results?.length !== 1) return Response.json({ error: "needs exactly one group" }, { status: 400 });
    const sent = await tg(env, "sendMessage", { chat_id: results[0].chat_id, text: String(body.announce).slice(0, 4000), parse_mode: "HTML" });
    return Response.json({ ok: !!sent?.ok, error: sent?.ok ? null : sent?.description || "send failed" });
  }
  // { webhook: true }: ask Telegram for the update types the bot needs, without dropping waiting messages.
  if (body.webhook) {
    const url = (await tg(env, "getWebhookInfo", {}))?.result?.url;
    const set = url ? await tg(env, "setWebhook", { url, secret_token: env.WEBHOOK_SECRET, allowed_updates: UPDATES }) : null;
    const me = Number(String(env.TELEGRAM_BOT_TOKEN).split(":")[0]);
    const { results } = await env.DB.prepare("SELECT DISTINCT chat_id FROM messages WHERE chat_id < ?1").bind(0).all();
    const status = await Promise.all((results || []).map(async (r) => (await tg(env, "getChatMember", { chat_id: r.chat_id, user_id: me }))?.result?.status));
    return Response.json({ ok: !!set?.ok, updates: (await tg(env, "getWebhookInfo", {}))?.result?.allowed_updates, botIs: status });
  }
  // { menu: true }: refresh the "/" menu after adding a command.
  if (body.menu) {
    const r = await Promise.all([{ type: "all_group_chats" }, { type: "default" }].map((scope) => tg(env, "setMyCommands", { commands: COMMANDS, scope })));
    return Response.json({ ok: r.every((m) => m?.ok) });
  }
  // { learn: true }: preview what it would learn, saved nowhere.
  if (body.learn) {
    const { results } = await env.DB.prepare("SELECT DISTINCT chat_id FROM messages WHERE chat_id < ?1 LIMIT 1").bind(0).all();
    return Response.json({ notes: results?.[0] ? await learnChat(env, results[0].chat_id, { force: true, dry: true }) : [] });
  }
  // { festival: "ugadi" }: preview a wish without sending it.
  if (body.festival) {
    const y = new Date().getUTCFullYear();
    const f = [...festivalsOf(y), ...festivalsOf(y + 1)].filter((x) => x.id === body.festival).pop();
    if (!f) return Response.json({ error: "unknown festival" }, { status: 404 });
    const stats = {};
    const text = await writeWish(env, f, stats);
    await recordCalls(env.DB, stats.calls, "lab");
    return Response.json({ wish: wishHtml(f, text), at: new Date(f.at).toISOString() });
  }
  // { say, from }: try a made-up message from a member on top of the latest real chat. Nothing is sent to the group.
  const prefix = String(body.text || "").slice(0, 60);
  const find = body.say
    ? env.DB.prepare("SELECT * FROM messages WHERE is_bot = 0 AND (?1 = '' OR user_name = ?1) ORDER BY id DESC LIMIT 1").bind(String(body.from || ""))
    : env.DB.prepare("SELECT * FROM messages WHERE is_bot = 0 AND text LIKE ?1 ORDER BY id DESC LIMIT 1").bind(prefix + "%");
  const target = (await find.all()).results?.[0];
  if (!target) return Response.json({ error: "message not found" }, { status: 404 });
  const before = body.say ? Number.MAX_SAFE_INTEGER : target.id;
  const text = body.say ? String(body.say).slice(0, 500) : target.text;
  const hist = (await env.DB.prepare("SELECT user_name, is_bot, reply_to_name, text FROM messages WHERE chat_id = ?1 AND thread_id IS ?2 AND id < ?3 ORDER BY id DESC LIMIT ?4").bind(target.chat_id, target.thread_id, before, SHOW).all()).results.reverse();
  const [members, people] = await Promise.all([MEMBERS.list(env.DB, target.chat_id), PEOPLE.list(env.DB, target.chat_id)]);
  const botName = (env.BOT_USERNAME || "YourBot").replace(/^@/, "").toLowerCase();
  const lastBot = [...hist].reverse().find((h) => h.is_bot);
  const repliedToBot = !body.say && target.reply_to_name === BOT_LABEL;
  const from = { id: roster(members, people).find((p) => p.name === target.user_name)?.id, first_name: target.user_name };
  const msg = { from, chat: { id: target.chat_id, type: "supergroup" }, text, reply_to_message: repliedToBot && lastBot ? { text: lastBot.text, from: { username: botName } } : undefined };
  const userText = cleanText(text, botName);
  const persona = buildPersona(botName, { seed: userText, comeback: isRoastingBot(userText, repliedToBot), name: identityName(env) });
  const messages = buildMessages(msg, userText, botName, hist, persona, members, await customMemes(env.DB), people, await NOTES.list(env.DB, target.chat_id), Array.isArray(body.lessons) ? body.lessons : (await LOOP.current(env.DB, target.chat_id)).lessons, await OLD.find(env.DB, target.chat_id, userText, msg.reply_to_message?.text, botName));
  const models = (Array.isArray(body.models) ? body.models : []).slice(0, 8);
  const rows = [];
  const results = await Promise.all(models.map(async (id) => {
    const [name, ...rest] = String(id).split(":");
    if (!PROVIDERS[name]) return { id, error: "unknown provider" };
    const model = rest.join(":");
    let error = null;
    const t = Date.now();
    const r = await freshReply(async (m, stats) => {
      const at = Date.now();
      const x = await callProvider(name, env, m, model, 20000);
      rows.push(usageRow(name, model, x, Date.now() - at));
      if (x.text) stats.model = model;
      else error = String(x.error).slice(0, 200);
      return x.text;
    }, messages, hist, msg, userText, members);
    return { id, ms: Date.now() - t, mode: r.mode, retried: !!r.retried, text: r.text || null, error: r.text ? null : error };
  }));
  await recordCalls(env.DB, rows, "lab");
  return Response.json({ message: text, from: target.user_name, results, ...(body.showPrompt ? { prompt: messages[1].content } : {}) });
}

async function memesApi(request, url, env) {
  const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
  if (!env.DB) return json({ error: "Database not configured" }, 500);
  try {
    if (request.method === "GET") {
      const items = await listMemes(env.DB, 500);
      return json({ builtIn: builtInCount, added: items.length, items });
    }
    if (request.method === "POST" && url.pathname === "/api/memes/tag") {
      const body = await request.json().catch(() => ({}));
      const lines = parseBatch(body.text);
      if (!lines.length) return json({ error: "Paste at least one meme, one per line" }, 400);
      return json({ items: await tagMemes(env, lines), max: MAX_BATCH });
    }
    if (request.method === "POST") {
      const body = await request.json().catch(() => ({}));
      const items = (Array.isArray(body.items) ? body.items : []).slice(0, MAX_BATCH);
      if (!items.length) return json({ error: "Nothing to save" }, 400);
      // Re-check the tags server-side: only known moods/languages, sane lengths.
      const safe = await tagMemes({ ...env, GEMINI_API_KEY: "", GROQ_API_KEY: "" }, items.map((i) => ({ line: String(i.line || "").slice(0, 200), when: String(i.when || "") }))).then((g) =>
        g.map((x, n) => ({ ...x, ...sanitize(items[n], x) })),
      );
      const r = await addMemes(env.DB, safe.filter((x) => x.line.length >= 2), { name: "dashboard" });
      return json({ added: r.added.length, skipped: r.skipped });
    }
    if (request.method === "DELETE") {
      const id = Number(url.searchParams.get("id"));
      if (!id) return json({ error: "id required" }, 400);
      return json({ removed: await removeMeme(env.DB, id) });
    }
    return json({ error: "Method not allowed" }, 405);
  } catch (e) {
    return json({ error: String(e).slice(0, 200) }, 500);
  }
}
function sanitize(item, base) {
  const known = new Set(Object.keys(MOOD_WORDS));
  const moods = String(Array.isArray(item.moods) ? item.moods.join(" ") : item.moods || "").toLowerCase().split(/[\s,]+/).filter((m, i, a) => known.has(m) && a.indexOf(m) === i).slice(0, 4);
  return {
    source: String(item.source || base.source).slice(0, 60),
    lang: ["te", "hi", "en", "any"].includes(item.lang) ? item.lang : base.lang,
    moods: moods.length ? moods : base.moods,
    when: String(item.when || base.when).slice(0, 120),
  };
}

// Secrets pasted on Windows can carry a stray line break; strip it.
function cleanEnv(env) {
  const out = { ...env };
  for (const k of ["TELEGRAM_BOT_TOKEN", "GROQ_API_KEY", "GEMINI_API_KEY", "WEBHOOK_SECRET", "BOT_USERNAME", "GROQ_MODEL", "GEMINI_MODEL", "DASHBOARD_KEY", "MONITOR_BOT_TOKENS", "ALERT_CHAT_ID", "DASHBOARD_URL", "GEMINI_LIMITS", "GROQ_LIMITS", "AI_ORDER"]) {
    if (typeof out[k] === "string") out[k] = out[k].trim();
  }
  return out;
}

export async function handleUpdate(update, env, received = Date.now()) {
  if (update.message_reaction) return LOOP.onReaction(env.DB, update.message_reaction);
  const msg = update.message;
  if (!msg || msg.from?.is_bot) return;

  const botName = (env.BOT_USERNAME || "").replace(/^@/, "").toLowerCase();
  const isGroup = msg.chat?.type === "group" || msg.chat?.type === "supergroup";
  const deliveryMs = msg.date ? Math.max(0, received - msg.date * 1000) : null;

  // Someone joined the group: welcome them.
  if (isGroup && msg.new_chat_members?.length) {
    return track(env, "welcome", msg, deliveryMs, received, async (stats) => {
      await welcome(env, msg, displayName, stats);
      return true;
    });
  }
  if (!msg.text) return;
  if (isGroup) count(env, "messages");

  // /nick, /birthday, /birthdays, /forgetme
  const command = parseCommand(msg, botName);
  if (command) {
    return track(env, "command", msg, deliveryMs, received, async (stats) => {
      stats.note = "/" + command.cmd;
      const r = await handleCommand(msg, env, command, displayName);
      return r?.ok !== false;
    });
  }

  const threadId = msg.is_topic_message ? msg.message_thread_id : null;
  const repliedToBot = msg.reply_to_message?.from?.username?.toLowerCase() === botName;
  // Learn who's who from the sender and from whoever they replied to.
  const seen = isGroup ? PEOPLE.saw(env.DB, msg.chat.id, [msg.from, repliedToBot ? null : msg.reply_to_message?.from]) : null;
  const userRow = {
    chatId: msg.chat.id,
    threadId,
    messageId: msg.message_id,
    userName: displayName(msg.from),
    isBot: false,
    // The bot's own Telegram name must not look like another person in the chat history.
    replyToName: msg.reply_to_message ? (repliedToBot ? BOT_LABEL : displayName(msg.reply_to_message.from)) : null,
    text: msg.text,
  };

  // Laughing at (or complaining about) the bot's last reply scores it.
  const scored = isGroup ? LOOP.onText(env.DB, msg, threadId, repliedToBot).catch((e) => console.error("score failed", e)) : null;

  if (!shouldReply(msg, botName)) {
    // Not for us: just remember it (only the last ~150 per chat/topic are kept).
    if (isGroup) {
      await scored; // reads the last message, so before this one is saved
      await Promise.all([seen, MEMORY.save(env.DB, userRow)]);
      // Someone laughed at a friend's message: laugh along with a reaction now and then, like a person would.
      const joke = msg.reply_to_message;
      if (isLaugh(msg.text) && joke?.message_id && joke.from && !joke.from.is_bot && joke.from.id !== msg.from.id) await laughAlong(env, msg.chat.id, joke.message_id);
      // A busy chat: join in without being asked (at most once every 10 minutes).
      const busy = await CHIME.due(env.DB, msg.chat.id, threadId);
      if (busy) return chimeIn(env, msg, threadId, busy, received);
    }
    return;
  }

  // "remind me at 8pm…" / "what did I miss?" in plain words.
  const natural = env.DB && isAsk(msg, isGroup) ? naturalCommand(cleanText(msg.text, botName)) : null;
  if (natural) {
    return track(env, "command", msg, deliveryMs, received, async (stats) => {
      stats.note = "/" + natural.cmd;
      const r = await handleCommand(msg, env, natural, displayName);
      await Promise.all([seen, isGroup ? MEMORY.save(env.DB, userRow) : null]);
      return r?.ok !== false;
    });
  }

  // Just laughing at the bot, thanking it or "ok": an emoji reaction instead of words (no AI call).
  const emoji = isGroup ? quickReaction(cleanText(msg.text, botName)) : null;
  if (emoji) {
    return track(env, "reaction", msg, deliveryMs, received, async (stats) => {
      await scored;
      const r = await react(env, msg.chat.id, msg.message_id, emoji);
      stats.note = r?.ok ? `reacted ${emoji}` : "reaction failed: " + String(r?.description || "").slice(0, 120);
      await Promise.all([seen, MEMORY.save(env.DB, userRow)]);
      return !!r?.ok;
    });
  }

  return track(env, "reply", msg, deliveryMs, received, async (stats) => {
    // Show "typing…" right away, and read the chat context + nicknames at the same time.
    const typing = tg(env, "sendChatAction", {
      chat_id: msg.chat.id,
      action: "typing",
      ...(msg.is_topic_message ? { message_thread_id: msg.message_thread_id } : {}),
    }).catch(() => {});
    await scored;
    const [history, members, people, added, notes, loop, found] = await Promise.all([
      isGroup ? MEMORY.recent(env.DB, msg.chat.id, threadId) : [],
      isGroup ? MEMBERS.list(env.DB, msg.chat.id) : [],
      isGroup ? PEOPLE.list(env.DB, msg.chat.id) : [],
      customMemes(env.DB),
      isGroup ? NOTES.list(env.DB, msg.chat.id) : [],
      isGroup && env.DB ? LOOP.current(env.DB, msg.chat.id) : { id: 0, lessons: [] },
      isGroup ? OLD.find(env.DB, msg.chat.id, cleanText(msg.text, botName), msg.reply_to_message?.text, botName) : null,
    ]);
    // Save this message (after reading history, so it isn't listed twice) while the AI thinks.
    const saving = isGroup ? MEMORY.save(env.DB, userRow) : null;
    console.log(JSON.stringify({ replyingIn: msg.chat?.type, chatId: msg.chat?.id, thread: threadId, history: history.length, deliveryMs }));

    const userText = cleanText(msg.text, botName);
    const comeback = isRoastingBot(userText, repliedToBot);
    const persona = buildPersona((env.BOT_USERNAME || "YourBot").replace(/^@/, ""), { seed: userText, comeback, name: identityName(env) });
    const prompt = buildMessages(msg, userText, botName, history, persona, members, added, people, notes, loop.lessons, found);
    const { mode, text: replyText, retried } = await freshReply((m, s) => askLLM(env, m, s), prompt, history, msg, userText, members, stats);
    stats.note = [mode, retried && "retried a repeat"].filter(Boolean).join(", ") || null;
    await Promise.all([typing, saving, seen]);
    if (!replyText) {
      stats.note = "no AI answered";
      return false;
    }

    // Telegram shows markdown literally: drop **bold** / __underline__ markers the model sometimes adds.
    const parts = bursts(humanize(replyText.replace(/\*\*(.+?)\*\*|__(.+?)__/g, "$1$2")));
    // Quote their message only when others have posted since, like people do; otherwise just answer.
    const quote = isGroup ? await postedSince(env.DB, msg.chat.id, msg.message_id) : false;
    const sent = await sendBurst(env, msg.chat.id, threadId, parts, quote ? msg.message_id : null);
    const sentText = parts.join("\n");
    if (isGroup && sent?.ok) count(env, "replies");
    if (!sent?.ok) stats.note = "telegram: " + String(sent?.description || "send failed").slice(0, 150);

    // Remember the bot's own reply too, so follow-up questions make sense.
    if (isGroup) {
      await MEMORY.save(env.DB, {
        chatId: msg.chat.id,
        threadId,
        messageId: sent?.result?.message_id ?? 0,
        userName: BOT_LABEL,
        isBot: true,
        replyToName: displayName(msg.from),
        text: sentText,
      });
    }
    if (isGroup && env.DB && sent?.ok && stats.model) {
      const quiet = people.some((p) => p.user_id === msg.from.id && p.no_learn);
      await LOOP.saveReply(env.DB, { chatId: msg.chat.id, messageId: sent.result?.message_id, mode, askerId: msg.from.id, asked: quiet ? "" : userText, reply: sentText, lessonSet: loop.id });
    }
    return !!sent?.ok;
  });
}

// Nobody tagged the bot, but the group is busy: one comment on the conversation, sent as a plain message.
async function chimeIn(env, msg, threadId, busy, received) {
  return track(env, "chime", msg, null, received, async (stats) => {
    const chatId = msg.chat.id;
    const botName = (env.BOT_USERNAME || "").replace(/^@/, "").toLowerCase();
    const [history, members, people, added, notes, loop] = await Promise.all([
      MEMORY.recent(env.DB, chatId, threadId),
      MEMBERS.list(env.DB, chatId),
      PEOPLE.list(env.DB, chatId),
      customMemes(env.DB),
      NOTES.list(env.DB, chatId),
      LOOP.current(env.DB, chatId),
    ]);
    const lately = history.filter((h) => !h.is_bot).slice(-4).map((h) => h.text).join(" ");
    const found = await OLD.find(env.DB, chatId, lately, null, botName);
    const userText = cleanText(msg.text, botName);
    const persona = buildPersona((env.BOT_USERNAME || "YourBot").replace(/^@/, ""), { seed: lately, name: identityName(env) });
    const prompt = buildMessages(msg, userText, botName, history, persona, members, added, people, notes, loop.lessons, found, busy);
    const { mode, text } = await freshReply((m, s) => askLLM(env, m, s), prompt, history, msg, userText, members, stats);
    if (!text || isSkip(text) || !stats.model) {
      stats.note = text && stats.model ? "chose to stay quiet" : "no AI answered";
      return !!stats.model;
    }
    stats.note = `chimed in (${busy} msgs in 10 min), ${mode || "no mode"}`;
    const parts = bursts(humanize(text.replace(/\*\*(.+?)\*\*|__(.+?)__/g, "$1$2")));
    const clean = parts.join("\n");
    const sent = await sendBurst(env, chatId, threadId, parts);
    if (!sent?.ok) {
      stats.note = "telegram: " + String(sent?.description || "send failed").slice(0, 150);
      return false;
    }
    count(env, "replies");
    await MEMORY.save(env.DB, { chatId, threadId, messageId: sent.result?.message_id ?? 0, userName: BOT_LABEL, isBot: true, replyToName: null, text: clean });
    await LOOP.saveReply(env.DB, { chatId, messageId: sent.result?.message_id, mode: mode || "banter", askerId: null, asked: "(chimed in on its own)", reply: clean, lessonSet: loop.id });
    return true;
  });
}

// Sends a reply as 1-3 quick messages, "typing…" and a short pause between them. Returns the first send.
async function sendBurst(env, chatId, threadId, parts, replyTo = null) {
  const where = { chat_id: chatId, ...(threadId ? { message_thread_id: threadId } : {}) };
  let first = null;
  for (const [i, text] of parts.entries()) {
    if (i) {
      await tg(env, "sendChatAction", { ...where, action: "typing" }).catch(() => {});
      await new Promise((ok) => setTimeout(ok, typingPause(text, Number(env.TYPING_PACE ?? 1))));
    }
    const quote = i === 0 && replyTo ? { reply_parameters: { message_id: replyTo, allow_sending_without_reply: true } } : {};
    const sent = await tg(env, "sendMessage", { ...where, text: text.slice(0, 4000), ...quote });
    if (i === 0) first = sent;
    if (!sent?.ok) break;
  }
  return first;
}

// Did anyone else post after this message (so a plain answer would be unclear)?
async function postedSince(db, chatId, messageId) {
  if (!db) return true;
  const r = await db.prepare("SELECT COUNT(*) AS n FROM messages WHERE chat_id = ?1 AND message_id > ?2 AND is_bot = 0").bind(chatId, messageId).all().catch(() => null);
  return (r?.results?.[0]?.n ?? 1) > 0;
}

const react = (env, chatId, messageId, emoji) => tg(env, "setMessageReaction", { chat_id: chatId, message_id: messageId, reaction: [{ type: "emoji", emoji }] }).catch(() => null);

// A 🤣 on the message the group is laughing at: at most once every 20 minutes, and only half the time.
async function laughAlong(env, chatId, messageId) {
  if (!env.DB || messageId % 2) return;
  if (await claim(env.DB, `laughed:${chatId}`, 20 * 60000)) await react(env, chatId, messageId, "🤣");
}

// Asks the AI and removes the MODE line. If the reply recycles the bot's recent jokes, asks once more
// (only then, so normal replies still cost one call).
export async function freshReply(ask, prompt, history, msg, userText, members = [], stats = {}) {
  const started = Date.now();
  const first = splitMode(await ask(prompt, stats));
  const mine = botTexts(history);
  const worn = wornOut(mine, allowedWords(msg, userText, members));
  // Also catches copying an example reply word for word, and Telugu/Hindi script (must be English letters).
  const script = INDIC.test(first.text);
  const repeat = first.text && (script || isRepeat(first.text, mine, worn) || isRepeat(first.text, EXAMPLES.map((x) => x.reply), []));
  // Skip the second try when the first was slow: Cloudflare stops background work after ~30 s.
  if ((first.text && !repeat) || Date.now() - started > 8000 || (!first.text && !first.mode)) return first;
  const again = {};
  const note = `Your draft was: "${first.text}"\n${script ? "Write Telugu and Hindi in ENGLISH LETTERS only." : "That repeats jokes you already made."} Write a completely different reply to the same message: new subject, new punchline, same MODE rules and ANSWER FORMAT.`;
  const second = splitMode(await ask([...prompt, { role: "user", content: note }], again));
  stats.calls = [...(stats.calls || []), ...(again.calls || [])];
  stats.llmMs = Date.now() - started;
  // askLLM returns its "too many jokes" line when out of quota: keep the first draft then.
  return second.text && again.model && !(INDIC.test(second.text) && !script) ? { ...second, retried: true } : first;
}
const INDIC = /[\u0900-\u0D7F]/;
const botTexts = (history) => history.filter((h) => h.is_bot).slice(-8).map((h) => h.text);
// Words that are never "overused": what the person just said, and their own name and nickname.
const allowedWords = (msg, userText, members = []) => [userText, msg.reply_to_message?.text, displayName(msg.from), members.find((m) => m.user_id === msg.from?.id)?.nickname].join(" ");

// Runs one piece of work and records how it went (for the health dashboard).
async function track(env, kind, msg, deliveryMs, received, work) {
  const id = await EVENTS.start(env.DB, kind, { chatType: msg.chat?.type, deliveryMs });
  const stats = {};
  let ok = false;
  try {
    ok = await work(stats);
  } catch (e) {
    stats.note = String(e).slice(0, 200);
    console.error(kind, "failed", e);
  }
  await Promise.all([EVENTS.finish(env.DB, id, { ...stats, ok, totalMs: Date.now() - received }), recordCalls(env.DB, stats.calls, "reply")]);
}

// Catch-up needs a group; reminders work in a DM too.
const isAsk = (msg, isGroup) => isGroup || naturalCommand(msg.text)?.cmd === "remind";

export function displayName(user) {
  if (!user) return "someone";
  return [user.first_name, user.last_name].filter(Boolean).join(" ") || user.username || "someone";
}

export function shouldReply(msg, botName) {
  // Private chat with the bot: always reply.
  if (msg.chat?.type === "private") return true;
  // Someone replied to one of the bot's messages.
  if (msg.reply_to_message?.from?.username?.toLowerCase() === botName) return true;
  // @mention or /command@botname.
  for (const e of msg.entities || []) {
    const part = msg.text.substr(e.offset, e.length).toLowerCase();
    if (e.type === "mention" && part === `@${botName}`) return true;
    if (e.type === "bot_command" && part.endsWith(`@${botName}`)) return true;
  }
  return false;
}

export function cleanText(text, botName) {
  const re = new RegExp(`@${botName}\\b`, "gi");
  const t = text.replace(re, "").replace(/^\/\w+(@\w+)?\s*/, "").trim();
  return t || "(they just tagged you without saying anything)";
}

// Builds the prompt: persona + recent group chat + the message to answer.
// chime: messages in the last 10 minutes when the bot joins in on its own (nobody asked); 0 for a normal reply.
export function buildMessages(msg, userText, botName, history = [], persona = buildPersona(botName), members = [], addedMemes = [], people = [], notes = [], lessons = [], found = null, chime = 0) {
  const everyone = roster(members, people);
  const realName = displayName(msg.from);
  const nick = everyone.find((p) => p.id === msg.from?.id)?.nick;
  const who = nick ? `${realName} (nickname: ${nick})` : realName;
  const tidy = (t) => explainMentions(t, everyone, botName);
  const parts = [];

  const whoIsWho = rosterText(everyone, botName);
  if (whoIsWho) parts.push(whoIsWho);
  // Who is part of this exchange: the sender, whoever they replied to, and anyone they named.
  const involved = [msg.from?.id, msg.reply_to_message?.from?.id, ...mentionedPeople(userText, everyone).map((p) => p.id)];
  const learned = notesText(notes, everyone, involved, [userText, ...history.slice(-8).map((h) => h.text)].join(" "));
  if (learned) parts.push(learned);
  const memory = memoryText(found, everyone, people);
  if (memory && !found.asks) parts.push(memory);
  parts.push(`YOUR MOOD TODAY: ${moodToday()} (a light flavour, never over the MODE).`);
  parts.push(timeNote());
  const today = istToday();
  const bdays = members.filter((p) => p.bday_day === today.day && p.bday_month === today.month);
  if (bdays.length) {
    parts.push(`TODAY IS THE BIRTHDAY OF: ${bdays.map((p) => p.nickname || p.display_name).join(", ")} 🎂 (work it in if it fits)`);
  }

  const festival = festivalNote();
  if (festival) parts.push(festival);

  if (history.length) {
    const lastBotLines = new Set(history.filter((h) => h.is_bot).slice(-5));
    const lines = history.map((h) => {
      const to = h.reply_to_name ? ` (replying to ${label(h.reply_to_name, everyone)})` : "";
      // Long pastes are trimmed: the gist is enough for context and saves tokens. The bot's own older
      // replies are cut shorter still, so it follows the people in the chat and doesn't copy itself.
      const max = h.is_bot && !lastBotLines.has(h) ? 60 : 300;
      const t = h.text.length > max ? h.text.slice(0, max) + "…" : h.text;
      return `[${label(h.user_name, everyone)}${to}]: ${tidy(t)}`;
    });
    parts.push(`RECENT GROUP CHAT (oldest first, for context):\n${lines.join("\n")}`);
  }

  const quoted = msg.reply_to_message;
  if (quoted?.text) {
    const qWho = quoted.from?.username?.toLowerCase() === botName ? BOT_LABEL : label(displayName(quoted.from), everyone);
    parts.push(`${who} is replying to this message from ${qWho}:\n"${tidy(quoted.text)}"`);
  }

  const picked = pickMemes(userText, [...history.slice(-8).map((h) => h.text), quoted?.text || ""], 3, addedMemes.length ? [...MEMES, ...addedMemes] : MEMES);
  // Naruto, Fairy Tail, Tollywood...: explain any reference in the message or the chat around it.
  const refs = refsText([userText, quoted?.text, ...history.slice(-6).reverse().filter((h) => !h.is_bot).map((h) => h.text)]);
  if (refs) parts.push(refs);
  if (picked.memes.length) {
    parts.push(`MEMES THAT FIT THIS MOMENT (mood: ${picked.moods.slice(0, 3).join(", ")}; optional - usually skip, use one only if it lands perfectly):\n${memesText(picked)}`);
  }

  // Hints only: the AI decides the MODE from the whole chat (modes.js).
  const maybeRoast = isRoastingBot(userText, quoted?.from?.username?.toLowerCase() === botName);
  const bot = botTexts(history);
  if (spiceOn()) {
    const seed = userText + (msg.message_id ?? "");
    const word = swearFor(seed, bot, true);
    const inBanter = swearFor(seed, bot, false, hasSpice([userText, ...history.filter((h) => !h.is_bot).slice(-6).map((h) => h.text)]));
    parts.push(`SWEARING THIS REPLY: in MODE roast_me or roast_request${inBanter ? " or banter" : ""} you may use "${word}" once, naturally (not as the last word). In every other MODE: no swear words.`);
  }
  // Last-second checklist: models copy the style of their own recent replies, so steer right before the reply.
  const worn = wornOut(bot, allowedWords(msg, userText, members));
  // Subjects the group talked about a lot, but not in this message or the last few: finished topics.
  const human = history.filter((h) => !h.is_bot).map((h) => h.text);
  const old = wornOut(human, `${allowedWords(msg, userText, members)} ${quoted?.text || ""} ${human.slice(-3).join(" ")}`, 10, 3).filter((w) => !worn.includes(w));
  parts.push(`BEFORE YOU REPLY:
- Pick the MODE from what they mean.${maybeRoast ? " This message has insult words: check who they are aimed at. It's roast_me only if they are aimed at YOU." : ""}
- ${chime ? "Comment on what they are saying right now. Use the older chat to understand it, not as a list of things to mention." : "Answer THIS message. Use the chat to understand it, not as a list of things to mention."}${worn.length ? `
- You have overused these lately, so do NOT use them or anything from the same subject (gadgets for a gadget word, and so on): ${worn.join(", ")}.` : ""}${old.length ? `
- Finished topics, not today's subject. Don't bring them back unless this message is about them: ${old.join(", ")}.` : ""}
- In MODE support or sad: stay with their news or feelings. No old jokes, no running jokes, no teasing.
- Never invent facts (times, plans, what someone said). If the chat doesn't say, say so with a joke.
- Short, like their texts: usually ONE line. Two thoughts? Two lines (each line is sent as its own message).
- Don't know it? Say so like a friend ("no idea ra") instead of guessing.
- Don't open with their name. Skip 💀.`);
  const about = mentioned(userText, everyone);
  if (about) parts.push(about);
  if (memory && found.asks) parts.push(memory); // they asked about the past: right next to the question, or the AI overlooks it
  parts.push(chime ? chimeTask(chime) : `NOW REPLY TO ${who}:\n${tidy(userText)}`);
  if (lessons.length) parts.push(lessonsText(lessons));
  parts.push(FORMAT);
  return [
    { role: "system", content: persona },
    { role: "user", content: parts.join("\n\n") },
  ];
}
