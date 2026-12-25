// Learns from an old Telegram Desktop export. tools/import-chat.mjs sends the chat in parts; each part
// refines the notes. Nothing is stored until { save: true }, and the old messages themselves never are.
import { count } from "./meter.js";
import { askLLM } from "./llm.js";
import { recordCalls } from "./usage.js";
import { MEMBERS } from "./members.js";
import { PEOPLE, roster } from "./people.js";
import { NOTES, cleanNotes, learnPrompt, safeNotes } from "./learn.js";

export const MAX_PART = 600;
const bad = (error, status = 400) => Response.json({ error }, { status });

export async function importApi(request, env) {
  if (request.method !== "POST" || !env.DB) return bad("POST with a database");
  const body = await request.json().catch(() => ({}));
  const db = env.DB;

  // The export must be of a group this bot is in: supergroups are exported without their -100 prefix.
  const id = Math.abs(Number(body.chat));
  if (!Number.isSafeInteger(id) || !id) return bad("no chat id");
  const { results: known } = await db.prepare("SELECT DISTINCT chat_id FROM (SELECT chat_id FROM messages UNION SELECT chat_id FROM people) WHERE chat_id IN (?1, ?2)").bind(Number(`-100${id}`), -id).all();
  const chatId = known?.[0]?.chat_id;
  if (!chatId) return bad("This export is not from a group the bot is in", 404);

  const [members, people, current] = await Promise.all([MEMBERS.list(db, chatId), PEOPLE.list(db, chatId), NOTES.list(db, chatId)]);
  const learnedKey = `learned:${chatId}`;
  const learned = Number((await db.prepare("SELECT value FROM settings WHERE key = ?1").bind(learnedKey).all()).results?.[0]?.value || 0);
  const out = people.filter((p) => p.no_learn);
  const outIds = new Set(out.map((p) => p.user_id));
  const outNames = out.flatMap((p) => [p.display_name, p.username]);

  // People from the export that the bot hasn't met yet.
  const who = roster(members, people).filter((p) => !outIds.has(p.id));
  const met = new Set(people.map((p) => p.user_id));
  const authors = new Map((Array.isArray(body.people) ? body.people : []).filter((p) => Number.isSafeInteger(p?.id) && p.name).map((p) => [p.id, String(p.name).slice(0, 80)]));
  for (const [pid, name] of authors) if (!met.has(pid)) who.push({ id: pid, name, username: null, isBot: false });

  const given = Array.isArray(body.notes)
    ? safeNotes(body.notes, outNames).filter((n) => n.kind !== "person" || who.some((p) => p.id === n.userId))
    : current.filter((n) => n.kind !== "taught").map((n) => ({ kind: n.kind, userId: n.user_id, text: n.text }));

  if (body.save) {
    if (!given.length) return bad("no notes to save");
    const now = Date.now();
    const newPeople = [...new Set(given.map((n) => n.userId))].filter((pid) => pid && authors.has(pid) && !met.has(pid));
    await db.batch([
      db.prepare("DELETE FROM notes WHERE chat_id = ?1 AND kind != 'taught'").bind(chatId),
      ...given.map((n) => db.prepare("INSERT INTO notes (chat_id, kind, user_id, text, ts) VALUES (?1, ?2, ?3, ?4, ?5)").bind(chatId, n.kind, n.userId, n.text, now)),
      ...newPeople.map((pid) => db.prepare("INSERT OR IGNORE INTO people (chat_id, user_id, display_name) VALUES (?1, ?2, ?3)").bind(chatId, pid, authors.get(pid))),
      // Chat learned while the import ran is learned again, on top of the imported notes.
      db.prepare("INSERT INTO settings (key, value) VALUES (?1, ?2) ON CONFLICT (key) DO UPDATE SET value = excluded.value").bind(learnedKey, String(Math.min(learned, Number(body.learned ?? learned)))),
    ]);
    return Response.json({ saved: given.length });
  }

  const botId = Number(String(env.TELEGRAM_BOT_TOKEN).split(":")[0]);
  const nameOf = (pid) => who.find((p) => p.id === pid)?.name;
  const messages = (Array.isArray(body.messages) ? body.messages : []).slice(0, MAX_PART)
    .filter((m) => m && typeof m.text === "string" && !outIds.has(m.id))
    .map((m) => ({ is_bot: m.id === botId, user_name: nameOf(m.id), text: m.text }))
    .filter((m) => m.is_bot || m.user_name);
  const notes = given.map((n) => ({ kind: n.kind, user_id: n.userId, text: n.text }));
  const reply = (list, extra = {}) => Response.json({ notes: list, learned, names: Object.fromEntries(who.map((p) => [p.id, p.name])), ...extra });
  if (!messages.length) return reply(given);
  const stats = {};
  const raw = await askLLM({ ...env, LLM_MAX_TOKENS: 2400, LLM_TIMEOUT_MS: 30000 }, learnPrompt(messages, notes, who, { old: true }), stats);
  await recordCalls(db, stats.calls, "import");
  const rows = stats.model ? cleanNotes(raw, who, outNames) : null;
  // A bad answer must not wipe what earlier parts taught it.
  if (!rows?.length) return Response.json({ error: "AI busy", retry: true }, { status: 503 });
  count(env, "imported", messages.length);
  return reply(rows);
}
