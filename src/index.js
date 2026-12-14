// Witty Telegram group bot on Cloudflare Workers + Groq (free tiers).
// Replies only when @mentioned or when someone replies to one of its messages.
// Remembers the last few group messages (Cloudflare D1) so it understands the context.

import { buildPersona } from "./persona.js";
import { MEMORY } from "./memory.js";
import { askLLM } from "./llm.js";
import { MEMBERS, istToday } from "./members.js";
import { parseCommand, handleCommand } from "./commands.js";
import { wishBirthdays, welcome } from "./greetings.js";
import { tg, COMMANDS } from "./telegram.js";
import { EVENTS } from "./events.js";
import { healthReport, DASHBOARD_HTML } from "./health.js";
import { checkAndAlert, sendAlert } from "./alerts.js";

const BIRTHDAY_CRON = "30 18 * * *";
const TG = (token, method) => `https://api.telegram.org/bot${token}/${method}`;

export default {
  async fetch(request, env, ctx) {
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
    if (url.pathname === "/api/health" || url.pathname === "/api/alert-test") {
      const key = (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
      const want = env.DASHBOARD_KEY || env.WEBHOOK_SECRET;
      if (!want || key !== want) return new Response("Forbidden", { status: 403 });
      if (url.pathname === "/api/alert-test") {
        if (request.method !== "POST") return new Response("Method not allowed", { status: 405 });
        if (!env.ALERT_CHAT_ID) return Response.json({ ok: false, error: "ALERT_CHAT_ID is not set" });
        const sent = await sendAlert(env, await healthReport(env, { light: true }), true);
        return Response.json({ ok: !!sent?.ok, error: sent?.ok ? null : sent?.description || "send failed" });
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

// Secrets pasted on Windows can carry a stray line break; strip it.
function cleanEnv(env) {
  const out = { ...env };
  for (const k of ["TELEGRAM_BOT_TOKEN", "GROQ_API_KEY", "GEMINI_API_KEY", "WEBHOOK_SECRET", "BOT_USERNAME", "GROQ_MODEL", "GEMINI_MODEL", "DASHBOARD_KEY", "MONITOR_BOT_TOKENS", "ALERT_CHAT_ID", "DASHBOARD_URL"]) {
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
    const [history, people] = await Promise.all([
      isGroup ? MEMORY.recent(env.DB, msg.chat.id, threadId) : [],
      isGroup ? MEMBERS.list(env.DB, msg.chat.id) : [],
    ]);
    // Save this message (after reading history, so it isn't listed twice) while the AI thinks.
    const saving = isGroup ? MEMORY.save(env.DB, userRow) : null;
    console.log(JSON.stringify({ replyingIn: msg.chat?.type, chatId: msg.chat?.id, thread: threadId, history: history.length, deliveryMs }));

    const userText = cleanText(msg.text, botName);
    const persona = buildPersona((env.BOT_USERNAME || "YourBot").replace(/^@/, ""));
    const replyText = await askLLM(env, buildMessages(msg, userText, botName, history, persona, people), stats);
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
  await EVENTS.finish(env.DB, id, { ...stats, ok, totalMs: Date.now() - received });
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
export function buildMessages(msg, userText, botName, history = [], persona = buildPersona(botName), people = []) {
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
      return `[${h.user_name}${to}]: ${h.text}`;
    });
    parts.push(`RECENT GROUP CHAT (oldest first, for context):\n${lines.join("\n")}`);
  }

  const quoted = msg.reply_to_message;
  if (quoted?.text) {
    const qWho = quoted.from?.username?.toLowerCase() === botName ? "YOU (the bot)" : displayName(quoted.from);
    parts.push(`${who} is replying to this message from ${qWho}:\n"${quoted.text}"`);
  }

  parts.push(`NOW REPLY TO ${who}:\n${userText}`);
  return [
    { role: "system", content: persona },
    { role: "user", content: parts.join("\n\n") },
  ];
}
