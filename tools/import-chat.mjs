// Teaches the bot from your group's old chat (Telegram Desktop export, JSON format).
//   node tools/import-chat.mjs "C:\path\to\ChatExport\result.json"          preview only
//   node tools/import-chat.mjs --save                                        save the last preview
// Options: --max 60000 (messages to read; a bigger chat is sampled, see pick), needs dashboard-key.local.txt and deploy.local.cmd
// (or the DASHBOARD_KEY and WORKER_URL environment variables).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const PART = 600; // same as MAX_PART in src/import.js
export const flat = (t) => (Array.isArray(t) ? t.map((x) => (typeof x === "string" ? x : x?.text || "")).join("") : String(t || ""));

// result.json -> { chat, people, messages } with only what learning needs.
// Too many messages for the free AI limits: take the newest half, and for the rest the liveliest
// stretches (reactions, laughing) spread evenly over the whole history, so every period counts.
const BLOCK = 100;
export function pick(messages, max) {
  if (messages.length <= max) return messages;
  const newest = messages.slice(-Math.ceil(max / 2));
  const older = messages.slice(0, -newest.length);
  const want = Math.floor((max - newest.length) / BLOCK);
  const blocks = [];
  for (let i = 0; i + BLOCK <= older.length; i += BLOCK) blocks.push(older.slice(i, i + BLOCK));
  if (!want || !blocks.length) return newest;
  const score = (b) => b.reduce((n, m) => n + m.fun, 0);
  const out = [];
  const step = Math.max(1, blocks.length / want);
  for (let s = 0; Math.floor(s) < blocks.length; s += step) {
    const group = blocks.slice(Math.floor(s), Math.max(Math.floor(s) + 1, Math.floor(s + step)));
    out.push(...group.reduce((a, b) => (score(b) > score(a) ? b : a)));
  }
  return [...out, ...newest];
}
const LAUGH = /😂|🤣|\b(?:ha){2,}|\blol|\blmao/i;

export function readExport(data, max = 60000) {
  if (!Array.isArray(data?.messages)) throw new Error("This isn't a single-chat export. Open the group, then Export chat history, format JSON.");
  const people = new Map();
  const messages = [];
  for (const m of data.messages) {
    const id = Number(/^user(\d+)$/.exec(m.from_id || "")?.[1]);
    const text = flat(m.text).replace(/\s+/g, " ").trim();
    // Skipped: joins and calls, photos without text, commands, and forwards (not their own words).
    if (m.type !== "message" || !id || !m.from || !text || text.startsWith("/") || m.forwarded_from) continue;
    people.set(id, m.from);
    const reactions = (m.reactions || []).reduce((n, r) => n + (r.count || 0), 0);
    messages.push({ id, text: text.slice(0, 220), fun: reactions * 2 + (LAUGH.test(text) ? 1 : 0) });
  }
  const kept = pick(messages, max);
  const ids = new Set(kept.map((m) => m.id));
  return { chat: data.id, total: messages.length, people: [...people].filter(([id]) => ids.has(id)).map(([id, name]) => ({ id, name })), messages: kept.map(({ id, text }) => ({ id, text })) };
}

async function main() {
  const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
  const local = (f) => { try { return fs.readFileSync(path.join(root, f), "utf8"); } catch { return ""; } };
  const key = process.env.DASHBOARD_KEY || local("dashboard-key.local.txt").trim();
  const url = process.env.WORKER_URL || local("deploy.local.cmd").match(/https:\/\/\S*workers\.dev/)?.[0];
  if (!key || !url) throw new Error("Set DASHBOARD_KEY and WORKER_URL first.");
  const previewFile = path.join(root, "import-preview.local.json");
  const call = async (body) => {
    const r = await fetch(url + "/api/import", { method: "POST", headers: { authorization: "Bearer " + key, "content-type": "application/json" }, body: JSON.stringify(body) });
    return r.json().catch(() => ({ error: "HTTP " + r.status, retry: r.status >= 500 }));
  };
  const wait = (s) => new Promise((ok) => setTimeout(ok, s * 1000));
  const args = process.argv.slice(2);

  if (args.includes("--save")) {
    if (!fs.existsSync(previewFile)) throw new Error("No preview yet. Run it with your result.json first.");
    const r = await call({ ...JSON.parse(fs.readFileSync(previewFile, "utf8")), save: true });
    if (r.error) throw new Error(r.error);
    fs.unlinkSync(previewFile);
    console.log(`Saved ${r.saved} notes. See them in the group with /vibe.`);
    return;
  }

  const maxAt = args.indexOf("--max");
  const max = maxAt >= 0 ? Number(args[maxAt + 1]) : 60000;
  const file = args.find((a, i) => !a.startsWith("--") && !(maxAt >= 0 && i === maxAt + 1));
  if (!file || !(max > 0)) throw new Error('Usage: node tools/import-chat.mjs "path\\to\\result.json" [--max 60000]');
  const x = readExport(JSON.parse(fs.readFileSync(file, "utf8")), max);
  const parts = Math.ceil(x.messages.length / PART);
  if (!parts) throw new Error("No text messages in this export.");
  console.log(`${x.total} text messages found, reading ${x.messages.length} of them in ${parts} parts.`);

  let notes = null, learned, names = {}, skipped = 0;
  for (let p = 0; p < parts; p++) {
    const messages = x.messages.slice(p * PART, (p + 1) * PART);
    let r;
    for (let tries = 0; tries < 4; tries++) {
      r = await call({ chat: x.chat, people: x.people, messages, notes });
      if (!r.retry) break;
      await wait(20 * (tries + 1));
    }
    if (r.error && !r.retry) throw new Error(r.error);
    if (r.error) skipped++;
    else {
      notes = r.notes;
      names = r.names;
      learned ??= r.learned;
      // Written after every part, so stopping early keeps the progress.
      fs.writeFileSync(previewFile, JSON.stringify({ chat: x.chat, people: x.people, notes, learned }));
    }
    console.log(`Part ${p + 1}/${parts} ${r.error ? "skipped (AI busy)" : `done, ${notes.length} notes`}`);
    if (p < parts - 1) await wait(8); // leaves room for live replies in the free AI limit
  }
  if (!notes) throw new Error("The AI was busy the whole time. Try again later; nothing was saved.");
  console.log(`\nWHAT IT LEARNED (not saved yet)${skipped ? `, ${skipped} parts skipped` : ""}:`);
  for (const n of notes) console.log(`- [${n.kind}] ${n.userId ? `${names[n.userId] || "someone"}: ` : ""}${n.text}`);
  console.log("\nHappy with it? Save with:  node tools/import-chat.mjs --save");
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((e) => { console.error("Stopped: " + e.message); process.exitCode = 1; });
}
