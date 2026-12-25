// Birthday wishes (run daily at 00:00 IST by a Cloudflare cron trigger) and new-member welcomes.
import { buildPersona } from "./persona.js";
import { askLLM } from "./llm.js";
import { MEMBERS, istToday } from "./members.js";
import { botName as identityName } from "./identity.js";
import { tg, escapeHtml } from "./telegram.js";
import { recordCalls } from "./usage.js";

function persona(env) {
  return buildPersona((env.BOT_USERNAME || "YourBot").replace(/^@/, ""), { clean: true, name: identityName(env) });
}

async function write(env, instruction, fallback, stats = {}) {
  const text = await askLLM(env, [
    { role: "system", content: persona(env) },
    { role: "user", content: instruction },
  ], stats);
  // Never let the 429 "too many jokes" line stand in for a birthday wish.
  return text && !text.startsWith("Arey, too many jokes") ? text : fallback;
}

// Sends one wish per birthday person (in the group they set it in), once per year.
export async function wishBirthdays(env, now = new Date()) {
  if (!env.DB) return 0;
  const today = istToday(now);
  const people = await MEMBERS.birthdaysOn(env.DB, today.dates, today.year);
  for (const p of people) {
    const name = p.nickname || p.display_name;
    const st = {};
    const wish = await write(
      env,
      `Today is ${name}'s birthday (real name: ${p.display_name}). Write a birthday wish for them for the group chat: ` +
        `2-3 short lines, funny and warm, with a TFI/Bollywood-style flourish, in a natural English/Telugu/Hindi mix ` +
        `(romanized). Address them as "${name}". Don't put their name at the very start; it is added for you.`,
      `Happy birthday ra! 🎉 Ee year nee life lo full blockbuster, zero flops. Thaggedhe Le! 🎂`,
      st,
    );
    await recordCalls(env.DB, st.calls, "birthday");
    const mention = `<a href="tg://user?id=${p.user_id}">${escapeHtml(name)}</a>`;
    const sent = await tg(env, "sendMessage", { chat_id: p.chat_id, text: `🎂 ${mention} ${escapeHtml(wish)}`, parse_mode: "HTML" });
    if (sent?.ok) await MEMBERS.markWished(env.DB, p.chat_id, p.user_id, today.year);
    else console.error("birthday wish failed", p.chat_id, JSON.stringify(sent).slice(0, 200));
  }
  console.log(JSON.stringify({ birthdayWishes: people.length, date: `${today.day}-${today.month}` }));
  return people.length;
}

// Welcomes people who join the group and tells them how to set their nickname/birthday.
export async function welcome(env, msg, displayName, stats = {}) {
  const people = (msg.new_chat_members || []).filter((u) => !u.is_bot);
  if (!people.length) return;
  const names = people.map(displayName).join(", ");
  const text = await write(
    env,
    `New member(s) just joined the group: ${names}. Welcome them in 1-2 funny, friendly lines (English/Telugu/Hindi mix, ` +
      `romanized). Then on a new line tell them to set a nickname with /nick and their birthday with /birthday DD-MM.`,
    `Welcome ${names}! 🎉 Group lo inko legend join ayyaru.\nSet your nickname with /nick and birthday with /birthday DD-MM 🎂`,
    stats,
  );
  await tg(env, "sendMessage", {
    chat_id: msg.chat.id,
    ...(msg.is_topic_message ? { message_thread_id: msg.message_thread_id } : {}),
    text,
    reply_parameters: { message_id: msg.message_id, allow_sending_without_reply: true },
  });
}
