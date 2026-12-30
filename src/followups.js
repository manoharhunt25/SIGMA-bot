// Follow-ups like a friend: a day or two after someone's plan (interview, exam, trip), the bot asks how it went.
// Plans are found by the regular learning run (learn.js), so this costs one short AI call per follow-up, and
// at most one follow-up per group per day, in the India evening (US morning) when both sides are awake.
import { askLLM } from "./llm.js";
import { recordCalls } from "./usage.js";
import { tg } from "./telegram.js";
import { MEMBERS } from "./members.js";
import { PEOPLE, BOT_LABEL, roster, shortNick } from "./people.js";
import { MEMORY } from "./memory.js";
import { buildPersona } from "./persona.js";
import { splitMode } from "./modes.js";
import { botName as identityName } from "./identity.js";
import { EVENTS } from "./events.js";
import { count } from "./meter.js";
import { humanize, claim } from "./human.js";
import { istDay } from "./learn.js";

const DAY = 86400e3;
const FROM_HOUR = 20, TO_HOUR = 22; // India time
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export async function followUps(env, now = Date.now()) {
  if (!env.DB) return 0;
  const hour = new Date(now + 5.5 * 3600e3).getUTCHours();
  if (hour < FROM_HOUR || hour >= TO_HOUR) return 0;
  const { results } = await env.DB.prepare("SELECT DISTINCT chat_id FROM plans WHERE asked = 0 AND due < ?1 AND due >= ?2").bind(istDay(now), istDay(now - 3 * DAY)).all();
  let sent = 0;
  for (const { chat_id } of results || []) sent += await followUp(env, chat_id, now);
  return sent;
}

async function followUp(env, chatId, now) {
  const db = env.DB;
  const plan = (await db.prepare("SELECT * FROM plans WHERE chat_id = ?1 AND asked = 0 AND due < ?2 AND due >= ?3 ORDER BY due DESC LIMIT 1").bind(chatId, istDay(now), istDay(now - 3 * DAY)).all()).results?.[0];
  if (!plan) return 0;
  const [members, people] = await Promise.all([MEMBERS.list(db, chatId), PEOPLE.list(db, chatId)]);
  const person = roster(members, people).find((p) => p.id === plan.user_id);
  const optedOut = people.some((p) => p.user_id === plan.user_id && p.no_learn);
  if (!person || optedOut) return db.prepare("UPDATE plans SET asked = 2 WHERE id = ?1").bind(plan.id).run().then(() => 0);
  if (!(await claim(db, `followup:${chatId}`, 20 * 3600e3, now))) return 0; // one a day per group

  const started = Date.now();
  const id = await EVENTS.start(db, "followup", { chatType: "supergroup" });
  const name = person.nick ? shortNick(person.nick) : person.name.split(/\s+/)[0];
  const day = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", weekday: "long" }).format(Date.parse(plan.due));
  const stats = {};
  const raw = await askLLM({ ...env, LLM_MAX_TOKENS: 120 }, [
    { role: "system", content: buildPersona((env.BOT_USERNAME || "YourBot").replace(/^@/, ""), { clean: true, name: identityName(env) }) },
    { role: "user", content: `Write ONE message to ${name} in the group. On ${day} they had this: ${plan.what}. Ask how it went, like a friend who remembered: casual, in the group's mix of Telugu, Hindi and English (English letters only), under 15 words, at most one emoji. Start with "${name}". Don't say you are following up, checking in, or that you remembered.` },
  ], stats);
  await recordCalls(db, stats.calls, "followup");
  let text = stats.model ? humanize(splitMode(raw).text).split("\n")[0].slice(0, 300) : "";
  if (!text) {
    await EVENTS.finish(db, id, { ok: false, totalMs: Date.now() - started, note: "no AI answered" });
    return 0; // the plan stays open: tomorrow evening tries again (within 3 days of it)
  }
  if (!text.toLowerCase().includes(name.toLowerCase())) text = `${name} ${text}`;
  // Their name becomes a mention, so Telegram tells them.
  const at = text.toLowerCase().indexOf(name.toLowerCase());
  const html = esc(text.slice(0, at)) + `<a href="tg://user?id=${plan.user_id}">${esc(text.slice(at, at + name.length))}</a>` + esc(text.slice(at + name.length));
  const sent = await tg(env, "sendMessage", { chat_id: chatId, text: html, parse_mode: "HTML" });
  await db.prepare("UPDATE plans SET asked = 1 WHERE id = ?1").bind(plan.id).run();
  if (sent?.ok) {
    count(env, "replies");
    await MEMORY.save(db, { chatId, threadId: null, messageId: sent.result?.message_id ?? 0, userName: BOT_LABEL, isBot: true, replyToName: person.name, text });
  }
  await EVENTS.finish(db, id, { ok: !!sent?.ok, totalMs: Date.now() - started, note: sent?.ok ? `asked how "${plan.what}" went` : "telegram: " + String(sent?.description || "send failed").slice(0, 150), model: stats.model });
  return sent?.ok ? 1 : 0;
}

export const PLANS = {
  forget: (db, chatId, userId) => db.prepare("DELETE FROM plans WHERE chat_id = ?1 AND user_id = ?2").bind(chatId, userId).run(),
};
