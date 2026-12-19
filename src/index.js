// Witty Telegram group bot on Cloudflare Workers + Groq (free tiers).
// Replies only when @mentioned or when someone replies to one of its messages.
// Remembers the last few group messages (Cloudflare D1) so it understands the context.

import { buildPersona, isRoastingBot, setSpice, spiceOn } from "./persona.js";
import { pickMemes, memesText, MEMES, MOOD_WORDS } from "./memes.js";
import { parseBatch, tagMemes, addMemes, listMemes, removeMeme, customMemes, builtInCount, MAX_BATCH } from "./meme-store.js";
import { MEMORY } from "./memory.js";
import { askLLM, callProvider, usageRow, PROVIDERS } from "./llm.js";
import { MEMBERS, istToday } from "./members.js";
import { parseCommand, handleCommand } from "./commands.js";
import { wishBirthdays, welcome } from "./greetings.js";
import { tg, COMMANDS } from "./telegram.js";
import { EVENTS } from "./events.js";
import { recordCalls, usageReport } from "./usage.js";
import { healthReport, DASHBOARD_HTML, chainModels } from "./health.js";
import { checkAndAlert, sendAlert } from "./alerts.js";

const BIRTHDAY_CRON = "30 18 * * *";
const TG = (token, method) => `https://api.telegram.org/bot${token}/${method}`;

export default {
  async fetch(request, env, ctx) {
    setSpice(env.SPICE_WORDS);
    env = cleanEnv(env);
    const url = new URL(request.url);

    // One-time setup: open https://<worker>/setup?key=<WEBHOOK_SECRET> in a browser.
    if (request.method === "GET" && url.pathname === "/setup") {
      if (url.searchParams.get("key") !== env.WEBHOOK_SECRET) {
        return new Response("Forbidden", { status: 403 });
      }
      const res = await fetch(TG(env.TELEGRAM_BOT_TOKEN, "setWebhook"), {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          url: `${url.origin}/webhook`,
          secret_token: env.WEBHOOK_SECRET,
          allowed_updates: ["message"],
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
      if (request.headers.get("X-Telegram-Bot-Api-Secret-Token") !== env.WEBHOOK_SECRET) {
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
      return new Response(DASHBOARD_HTML, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });
    }
    if (url.pathname === "/api/health" || url.pathname === "/api/alert-test" || url.pathname === "/api/usage" || url.pathname.startsWith("/api/memes") || url.pathname === "/api/lab") {
      const key = (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
      const want = env.DASHBOARD_KEY || env.WEBHOOK_SECRET;
      if (!want || key !== want) return new Response("Forbidden", { status: 403 });
      if (url.pathname === "/api/alert-test") {
        if (request.method !== "POST") return new Response("Method not allowed", { status: 405 });
        if (!env.ALERT_CHAT_ID) return Response.json({ ok: false, error: "ALERT_CHAT_ID is not set" });
        const sent = await sendAlert(env, await healthReport(env, { light: true }), true);
        return Response.json({ ok: !!sent?.ok, error: sent?.ok ? null : sent?.description || "send failed" });
      }
      if (url.pathname.startsWith("/api/memes")) return memesApi(request, url, env);
      if (url.pathname === "/api/lab") return labApi(request, env);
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
    env = cleanEnv(env);
    if (event.cron !== BIRTHDAY_CRON) {
      ctx.waitUntil(checkAndAlert(env).catch((e) => console.error("alert check failed", e)));
      return;
    }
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
  const prefix = String(body.text || "").slice(0, 60);
  const target = (await env.DB.prepare("SELECT * FROM messages WHERE is_bot = 0 AND text LIKE ?1 ORDER BY id DESC LIMIT 1").bind(prefix + "%").all()).results?.[0];
  if (!target) return Response.json({ error: "message not found" }, { status: 404 });
  const hist = (await env.DB.prepare("SELECT user_name, is_bot, reply_to_name, text FROM messages WHERE chat_id = ?1 AND thread_id IS ?2 AND id < ?3 ORDER BY id DESC LIMIT 25").bind(target.chat_id, target.thread_id, target.id).all()).results.reverse();
  const people = await MEMBERS.list(env.DB, target.chat_id);
  const botName = (env.BOT_USERNAME || "YourBot").replace(/^@/, "").toLowerCase();
  const lastBot = [...hist].reverse().find((h) => h.is_bot);
  const repliedToBot = target.reply_to_name === "YOU (the bot)" || /bot/i.test(target.reply_to_name || "");
  const msg = { from: { first_name: target.user_name }, chat: { id: target.chat_id, type: "supergroup" }, text: target.text, reply_to_message: repliedToBot && lastBot ? { text: lastBot.text, from: { username: botName } } : undefined };
  const userText = cleanText(target.text, botName);
  const persona = buildPersona(botName, { seed: userText, comeback: isRoastingBot(userText, repliedToBot) });
  const messages = buildMessages(msg, userText, botName, hist, persona, people, await customMemes(env.DB));
  const models = (Array.isArray(body.models) ? body.models : []).slice(0, 8);
  const results = await Promise.all(models.map(async (id) => {
    const [name, ...rest] = String(id).split(":");
    if (!PROVIDERS[name]) return { id, error: "unknown provider" };
    const t = Date.now();
    const r = await callProvider(name, env, messages, rest.join(":"), 20000);
    return { id, ms: Date.now() - t, text: r.text || null, error: r.text ? null : String(r.error).slice(0, 200), row: usageRow(name, rest.join(":"), r, Date.now() - t) };
  }));
  await recordCalls(env.DB, results.filter((r) => r.row).map((r) => r.row), "lab");
  return Response.json({ message: target.text, comeback: isRoastingBot(userText, repliedToBot), results: results.map(({ row, ...r }) => r) });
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
  const userRow = {
    chatId: msg.chat.id,
    threadId,
    messageId: msg.message_id,
    userName: displayName(msg.from),
    isBot: false,
    replyToName: msg.reply_to_message ? displayName(msg.reply_to_message.from) : null,
    text: msg.text,
  };

  if (!shouldReply(msg, botName)) {
    // Not for us: just remember it (only the last ~40 per chat/topic are kept).
    if (isGroup) await MEMORY.save(env.DB, userRow);
    return;
  }

  return track(env, "reply", msg, deliveryMs, received, async (stats) => {
    // Show "typing…" right away, and read the chat context + nicknames at the same time.
    const typing = tg(env, "sendChatAction", {
      chat_id: msg.chat.id,
      action: "typing",
      ...(msg.is_topic_message ? { message_thread_id: msg.message_thread_id } : {}),
    }).catch(() => {});
    const [history, people, added] = await Promise.all([
      isGroup ? MEMORY.recent(env.DB, msg.chat.id, threadId) : [],
      isGroup ? MEMBERS.list(env.DB, msg.chat.id) : [],
      customMemes(env.DB),
    ]);
    // Save this message (after reading history, so it isn't listed twice) while the AI thinks.
    const saving = isGroup ? MEMORY.save(env.DB, userRow) : null;
    console.log(JSON.stringify({ replyingIn: msg.chat?.type, chatId: msg.chat?.id, thread: threadId, history: history.length, deliveryMs }));

    const userText = cleanText(msg.text, botName);
    const comeback = isRoastingBot(userText, msg.reply_to_message?.from?.username?.toLowerCase() === botName);
    const persona = buildPersona((env.BOT_USERNAME || "YourBot").replace(/^@/, ""), { seed: userText, comeback });
    if (comeback) stats.note = "comeback mode";
    const replyText = await askLLM(env, buildMessages(msg, userText, botName, history, persona, people, added), stats);
    await Promise.all([typing, saving]);
    if (!replyText) {
      stats.note = "no AI answered";
      return false;
    }

    const sent = await tg(env, "sendMessage", {
      chat_id: msg.chat.id,
      // Keep the reply in the same topic when the group uses topics.
      ...(msg.is_topic_message ? { message_thread_id: msg.message_thread_id } : {}),
      text: replyText.slice(0, 4000),
      reply_parameters: { message_id: msg.message_id, allow_sending_without_reply: true },
    });
    if (!sent?.ok) stats.note = "telegram: " + String(sent?.description || "send failed").slice(0, 150);

    // Remember the bot's own reply too, so follow-up questions make sense.
    if (isGroup) {
      await MEMORY.save(env.DB, {
        chatId: msg.chat.id,
        threadId,
        messageId: sent?.result?.message_id ?? 0,
        userName: "YOU (the bot)",
        isBot: true,
        replyToName: displayName(msg.from),
        text: replyText,
      });
    }
    return !!sent?.ok;
  });
}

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
export function buildMessages(msg, userText, botName, history = [], persona = buildPersona(botName), people = [], addedMemes = []) {
  const nickOf = new Map(people.filter((p) => p.nickname).map((p) => [p.user_id, p.nickname]));
  const realName = displayName(msg.from);
  const who = nickOf.has(msg.from?.id) ? `${realName} (nickname: ${nickOf.get(msg.from.id)})` : realName;
  const parts = [];

  const named = people.filter((p) => p.nickname);
  if (named.length) {
    parts.push(`GROUP MEMBERS' NICKNAMES (call people by these):\n${named.map((p) => `- ${p.display_name} = "${p.nickname}"`).join("\n")}`);
  }
  const today = istToday();
  const bdays = people.filter((p) => p.bday_day === today.day && p.bday_month === today.month);
  if (bdays.length) {
    parts.push(`TODAY IS THE BIRTHDAY OF: ${bdays.map((p) => p.nickname || p.display_name).join(", ")} 🎂 (work it in if it fits)`);
  }

  if (history.length) {
    const lines = history.map((h) => {
      const to = h.reply_to_name ? ` (replying to ${h.reply_to_name})` : "";
      // Long pastes are trimmed: the gist is enough for context and saves tokens.
      const t = h.text.length > 300 ? h.text.slice(0, 300) + "…" : h.text;
      return `[${h.user_name}${to}]: ${t}`;
    });
    parts.push(`RECENT GROUP CHAT (oldest first, for context):\n${lines.join("\n")}`);
  }

  const quoted = msg.reply_to_message;
  if (quoted?.text) {
    const qWho = quoted.from?.username?.toLowerCase() === botName ? "YOU (the bot)" : displayName(quoted.from);
    parts.push(`${who} is replying to this message from ${qWho}:\n"${quoted.text}"`);
  }

  const picked = pickMemes(userText, [...history.slice(-8).map((h) => h.text), quoted?.text || ""], 3, addedMemes.length ? [...MEMES, ...addedMemes] : MEMES);
  if (picked.memes.length) {
    parts.push(`MEMES THAT FIT THIS MOMENT (mood: ${picked.moods.slice(0, 3).join(", ")}; optional - usually skip, use one only if it lands perfectly):\n${memesText(picked)}`);
  }

  if (isRoastingBot(userText, quoted?.from?.username?.toLowerCase() === botName)) {
    parts.push(`COMEBACK MODE: ${who} is roasting YOU. Don't apologise or get defensive. Hit back harder but playful, using something specific they said or did in the chat. ONE line.${spiceOn() ? " Use one word from your SWEARING list in it." : ""}`);
  }
  parts.push(`NOW REPLY TO ${who}:\n${userText}`);
  return [
    { role: "system", content: persona },
    { role: "user", content: parts.join("\n\n") },
  ];
}
