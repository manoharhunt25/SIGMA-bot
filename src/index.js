// Witty Telegram group bot on Cloudflare Workers + Groq (free tiers).
// Replies only when @mentioned or when someone replies to one of its messages.
// Remembers the last few group messages (Cloudflare D1) so it understands the context.

import { buildPersona } from "./persona.js";
import { MEMORY } from "./memory.js";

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
      return new Response(await res.text(), {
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
      if (update) ctx.waitUntil(handleUpdate(update, env).catch((e) => console.error(e)));
      return new Response("ok");
    }

    return new Response("Witty bot is running.");
  },
};

// Secrets pasted on Windows can carry a stray line break; strip it.
function cleanEnv(env) {
  const out = { ...env };
  for (const k of ["TELEGRAM_BOT_TOKEN", "GROQ_API_KEY", "WEBHOOK_SECRET", "BOT_USERNAME", "GROQ_MODEL"]) {
    if (typeof out[k] === "string") out[k] = out[k].trim();
  }
  return out;
}

export async function handleUpdate(update, env) {
  const msg = update.message;
  if (!msg || !msg.text || msg.from?.is_bot) return;

  const botName = (env.BOT_USERNAME || "").replace(/^@/, "").toLowerCase();
  const isGroup = msg.chat?.type === "group" || msg.chat?.type === "supergroup";
  const threadId = msg.is_topic_message ? msg.message_thread_id : null;
  const replying = shouldReply(msg, botName);

  // Read the recent chat BEFORE saving this message, so it isn't listed twice.
  const history = replying && isGroup ? await MEMORY.recent(env.DB, msg.chat.id, threadId) : [];

  // Remember every group message (only the last ~40 per chat/topic are kept).
  if (isGroup) {
    await MEMORY.save(env.DB, {
      chatId: msg.chat.id,
      threadId,
      messageId: msg.message_id,
      userName: displayName(msg.from),
      isBot: false,
      replyToName: msg.reply_to_message ? displayName(msg.reply_to_message.from) : null,
      text: msg.text,
    });
  }

  if (!replying) return;
  console.log(JSON.stringify({ replyingIn: msg.chat?.type, chatId: msg.chat?.id, thread: threadId, history: history.length }));

  const userText = cleanText(msg.text, botName);
  const persona = buildPersona((env.BOT_USERNAME || "YourBot").replace(/^@/, ""));
  const replyText = await askGroq(env, buildMessages(msg, userText, botName, history, persona));
  if (!replyText) return;

  const res = await fetch(TG(env.TELEGRAM_BOT_TOKEN, "sendMessage"), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      chat_id: msg.chat.id,
      // Keep the reply in the same topic when the group uses topics.
      ...(msg.is_topic_message ? { message_thread_id: msg.message_thread_id } : {}),
      text: replyText.slice(0, 4000),
      reply_parameters: { message_id: msg.message_id, allow_sending_without_reply: true },
    }),
  });

  // Remember the bot's own reply too, so follow-up questions make sense.
  if (isGroup) {
    const sent = await res.json().catch(() => null);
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
export function buildMessages(msg, userText, botName, history = [], persona = buildPersona(botName)) {
  const who = displayName(msg.from);
  const parts = [];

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

async function askGroq(env, messages) {
  const model = env.GROQ_MODEL || "openai/gpt-oss-120b";
  const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: {
      authorization: `Bearer ${env.GROQ_API_KEY}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      model,
      messages,
      temperature: 0.9,
      // Reasoning models spend some tokens thinking before the reply.
      max_tokens: 800,
      ...(model.startsWith("openai/gpt-oss") ? { reasoning_effort: "low" } : {}),
      ...(model.startsWith("qwen/") ? { reasoning_format: "hidden" } : {}),
    }),
  });
  if (!res.ok) {
    console.error("Groq error", res.status, await res.text());
    return res.status === 429 ? "Arey, too many jokes at once 😵 Give me a minute, I'll be back." : null;
  }
  const data = await res.json();
  return data.choices?.[0]?.message?.content?.trim();
}
