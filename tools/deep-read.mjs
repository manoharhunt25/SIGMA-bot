// Reads the WHOLE old chat (every text message, Telegram Desktop JSON export) to grow the bot's personality:
// the group's own words, its legends, and how each person talks. Runs on your PC: the history goes to the bot's AI
// in big stretches, and only the short notes it writes are saved. The messages themselves are never stored.
//   node tools/deep-read.mjs "C:\path\to\ChatExport\result.json"   read everything (run again to continue if it stops)
//   node tools/deep-read.mjs --save                                 save what it learned (replaces the last deep read)
// Needs dashboard-key.local.txt and deploy.local.cmd (or the DASHBOARD_KEY and WORKER_URL environment variables).
// Progress is kept in deep-read.local.json (private, never committed). It prints counts only, never chat content.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { flat } from "./import-chat.mjs";

export const STRETCH = 3000; // messages per AI call (same as MAX_DEEP_PART in src/import.js)
const WAIT = 13; // seconds between calls, to stay under Gemini's free per-minute token limit
const MERGE_GROUP = 300; // notes per merge call
const LAUGH_ONLY = /^(?:[\s😂🤣😆😹💀]+|(?:ha|he|hi){2,}\w*|(?:lol|lmao|lmfao|rofl)+\W*)$/iu;
const STOP = new Set("the and for you that this with are was have not but what all can your just from they his her will one about there when out get had been were more how like its who now them then than him did has also our any only very see may way too too yeah okay bro".split(" "));

// Every text message -> { id, text, date }; laugh-only replies become a 😂xN mark on the message they laughed at.
export function readAll(data) {
  if (!Array.isArray(data?.messages)) throw new Error("This isn't a single-chat export. Open the group, then Export chat history, format JSON.");
  const people = new Map();
  const out = [];
  let total = 0, texts = 0;
  for (const m of data.messages) {
    total++;
    const id = Number(/^user(\d+)$/.exec(m.from_id || "")?.[1]);
    const text = flat(m.text).replace(/\s+/g, " ").trim();
    if (m.type !== "message" || !id || !m.from || !text || text.startsWith("/") || m.forwarded_from) continue;
    people.set(id, m.from);
    texts++;
    const reactions = (m.reactions || []).reduce((n, r) => n + (r.count || 0), 0);
    if (LAUGH_ONLY.test(text)) {
      // Credit the latest message by someone else among the last three.
      const target = out.slice(-3).reverse().find((x) => x.id !== id);
      if (target) target.fun++;
      continue;
    }
    out.push({ id, text: text.slice(0, 240), date: String(m.date || "").slice(0, 7), fun: reactions });
  }
  const messages = out.map((m) => ({ id: m.id, date: m.date, text: m.fun >= 2 ? `${m.text} 😂x${m.fun}` : m.text }));
  return { chat: data.id, total, texts, people: [...people].map(([id, name]) => ({ id, name })), messages };
}

// Counts over the whole chat, with no AI: the words they use most and who talks most.
export function chatStats(messages) {
  const words = new Map(), by = new Map();
  for (const m of messages) {
    by.set(m.id, (by.get(m.id) || 0) + 1);
    for (const w of m.text.toLowerCase().match(/[a-z]{3,}/g) || []) if (!STOP.has(w)) words.set(w, (words.get(w) || 0) + 1);
  }
  const top = [...words].sort((a, b) => b[1] - a[1]).slice(0, 150);
  return { words: top.map(([w, n]) => `${w} ${n}`).join(", "), active: [...by].sort((a, b) => b[1] - a[1]).slice(0, 15) };
}

export const stretches = (messages, size = STRETCH) => Array.from({ length: Math.ceil(messages.length / size) }, (_, i) => messages.slice(i * size, (i + 1) * size));
const period = (part) => (part[0].date === part.at(-1).date ? part[0].date : `${part[0].date} to ${part.at(-1).date}`);

async function main() {
  const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
  const local = (f) => { try { return fs.readFileSync(path.join(root, f), "utf8"); } catch { return ""; } };
  const key = process.env.DASHBOARD_KEY || local("dashboard-key.local.txt").trim();
  const url = process.env.WORKER_URL || local("deploy.local.cmd").match(/https:\/\/\S*workers\.dev/)?.[0];
  if (!key || !url) throw new Error("Set DASHBOARD_KEY and WORKER_URL first.");
  const progressFile = path.join(root, "deep-read.local.json");
  const load = () => (fs.existsSync(progressFile) ? JSON.parse(fs.readFileSync(progressFile, "utf8")) : null);
  const store = (p) => fs.writeFileSync(progressFile, JSON.stringify(p));
  const call = async (body) => {
    const r = await fetch(url + "/api/import", { method: "POST", headers: { authorization: "Bearer " + key, "content-type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
    if (!r) return { error: "network", retry: true };
    return r.json().catch(() => ({ error: "HTTP " + r.status, retry: r.status >= 500 }));
  };
  const wait = (s) => new Promise((ok) => setTimeout(ok, s * 1000));
  // Retries a busy AI; stops the run (resumable) when the daily limit is used up.
  const tryCall = async (body) => {
    let limited = 0;
    for (let tries = 0; tries < 5; tries++) {
      const r = await call(body);
      if (!r.retry) return r;
      if (r.limited && ++limited >= 3) return { stop: "The free AI limit for today is used up. Run the same command tomorrow: it continues where it stopped." };
      await wait(30 * (tries + 1));
    }
    return { skip: true };
  };
  const count = (notes) => ["lingo", "lore", "trait"].map((k) => `${notes.filter((n) => n.kind === k).length} ${k}`).join(", ");
  const args = process.argv.slice(2);

  if (args.includes("--save")) {
    const p = load();
    if (!p?.final) throw new Error("Nothing to save yet. Run it with your result.json first.");
    const r = await call({ chat: p.chat, people: p.people, mode: "save-deep", read: p.texts || p.read, notes: p.final });
    if (r.error) throw new Error(r.error);
    console.log(`Saved ${r.saved} notes (${count(p.final)}). See them in the group with /vibe and /vibe people.`);
    return;
  }

  const file = args.find((a) => !a.startsWith("--"));
  if (!file) throw new Error('Usage: node tools/deep-read.mjs "path\\to\\result.json"   then   node tools/deep-read.mjs --save');
  const x = readAll(JSON.parse(fs.readFileSync(file, "utf8")));
  const parts = stretches(x.messages);
  let p = load();
  if (!p || p.chat !== x.chat || p.parts !== parts.length) p = { chat: x.chat, people: x.people, parts: parts.length, done: [], notes: [], read: 0 };
  p.texts = x.texts;
  console.log(`${x.total} messages in the export, ${x.messages.length} with text to read, in ${parts.length} stretches of ${STRETCH}. ${p.done.length} already read.`);

  for (let i = 0; i < parts.length; i++) {
    if (p.done.includes(i)) continue;
    const t = Date.now();
    const r = await tryCall({ chat: x.chat, people: x.people, mode: "deep", period: period(parts[i]), messages: parts[i].map(({ id, text }) => ({ id, text })) });
    if (r.stop) { store(p); console.log(r.stop); return; }
    if (r.error && !r.retry && !r.skip) throw new Error(r.error);
    if (!r.skip) {
      const year = parts[i][0].date.slice(0, 4);
      p.notes.push(...r.notes.map((n) => ({ kind: n.kind, userId: n.userId, text: n.text, period: year })));
      p.read += r.read;
      p.done.push(i);
      store(p);
    }
    console.log(`Stretch ${i + 1}/${parts.length} (${parts[i][0].date}) ${r.skip ? "skipped, AI busy (run again later to retry it)" : `read, ${r.notes.length} notes`} in ${Math.round((Date.now() - t) / 1000)} s`);
    await wait(WAIT);
  }
  if (p.done.length < parts.length) { console.log(`${parts.length - p.done.length} stretches were skipped. Run the same command again to read them.`); return; }

  // Merge: groups of notes in time order, then all of them together.
  const stats = chatStats(x.messages);
  const years = `${x.messages[0].date.slice(0, 4)} to ${x.messages.at(-1).date.slice(0, 4)}`;
  const info = { total: x.messages.length, years, words: stats.words, active: stats.active };
  console.log(`Read ${p.read} messages, ${p.notes.length} notes (${count(p.notes)}). Merging them...`);
  let mid = [];
  for (let i = 0; i < p.notes.length; i += MERGE_GROUP) {
    const group = p.notes.slice(i, i + MERGE_GROUP);
    const r = await tryCall({ chat: x.chat, people: x.people, mode: "merge", candidates: group, ...info });
    if (r.stop) { console.log(r.stop); return; }
    // A group the AI couldn't merge goes into the final merge as it is.
    const span = `${group[0].period}-${group.at(-1).period}`;
    mid.push(...(r.notes || group).map((n) => ({ kind: n.kind, userId: n.userId, text: n.text, period: n.period || span })));
    console.log(`Merged notes ${i + 1}-${i + group.length}`);
    await wait(WAIT);
  }
  const r = await tryCall({ chat: x.chat, people: x.people, mode: "merge", final: true, candidates: mid, ...info });
  if (r.stop || !r.notes) { console.log(r.stop || "The final merge failed. Run the same command again."); return; }
  p.final = r.notes.map(({ kind, userId, text }) => ({ kind, userId, text }));
  store(p);
  console.log(`\nDone: read all ${p.texts} text messages (${p.read} as text, the rest were laughs marked on the jokes). It learned ${p.final.length} notes (${count(p.final)}), not saved yet.\nSave them with:  node tools/deep-read.mjs --save`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((e) => { console.error("Stopped: " + e.message); process.exitCode = 1; });
}
