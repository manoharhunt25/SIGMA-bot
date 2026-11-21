// Witty Telegram group bot on Cloudflare Workers + Groq (free tiers).
// Replies only when @mentioned or when someone replies to one of its messages.

import { PERSONA } from "./persona.js";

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
  if (!shouldReply(msg, botName)) return;
  console.log(JSON.stringify({ replyingIn: msg.chat?.type, chatId: msg.chat?.id, thread: msg.message_thread_id }));

  const userText = cleanText(msg.text, botName);
  const replyText = await askGroq(env, buildMessages(msg, userText, botName));
  if (!replyText) return;

  await fetch(TG(env.TELEGRAM_BOT_TOKEN, "sendMessage"), {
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
  const t = text.replace(re, "").replace(/^\/\w+\s*/, "").trim();
  return t || "(they just tagged you without saying anything)";
}

export function buildMessages(msg, userText, botName) {
  const who = msg.from?.first_name || "someone";
  const messages = [{ role: "system", content: PERSONA }];

  // Give the bot the message being replied to, so it understands the context.
  const quoted = msg.reply_to_message;
  if (quoted?.text) {
    const isBot = quoted.from?.username?.toLowerCase() === botName;
    if (isBot) {
      messages.push({ role: "assistant", content: quoted.text });
    } else {
      const qWho = quoted.from?.first_name || "someone";
      messages.push({ role: "user", content: `[Earlier message from ${qWho}]: ${quoted.text}` });
    }
  }
  messages.push({ role: "user", content: `[${who}]: ${userText}` });
  return messages;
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
      max_tokens: 600,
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
