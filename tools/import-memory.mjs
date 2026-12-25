// Makes your group's old chat searchable for the bot (Telegram Desktop export, JSON format).
//   node tools/import-memory.mjs "C:\path\to\ChatExport\result.json" --check     only shows what would be stored
//   node tools/import-memory.mjs "C:\path\to\ChatExport\result.json"             uploads it (run again to continue)
// Options: --max 20000 (conversations per run; Cloudflare's free plan allows 100,000 database writes a day)
// Private lines are removed here, on your computer, before anything is uploaded. People who used /forgetme are left out.
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { flat } from "./import-chat.mjs";
import { PRIVATE, namesPerson } from "../src/learn.js";
import { joinBody } from "../src/oldchat.js";

// Explicit words are stored rot13-encoded, so they don't appear in the public repo.
const ADULT = "ahqrf?|cbea\\j*|encr\\j*|ivetva\\j*|pbaqbzf?".replace(/[a-z]/g, (c) => String.fromCharCode(((c.charCodeAt(0) - 84) % 26) + 97));
// On top of the notes' filter: money, documents, health, family trouble and explicit talk.
const MORE_PRIVATE = new RegExp(String.raw`\d[\d\s-]{7,}\d|\b(?:lpa|ctc|bank|acc(?:oun)?t|ifsc|upi|aa?dha?a?r|pan ?card|passport|kyc|pin|ssn|h-?1-?b|i-?20|green ?card|hospital|surgery|doctor|tablets?|tumou?r|covid|hiv|died|death|dead ?body|passed away|funeral|pelli|${ADULT}|lovers?|love you|i love her|ex-?gf|gf|bf|police|arrest\w*)\b`, "i");
export const isPrivate = (t) => PRIVATE.test(t) || MORE_PRIVATE.test(t);

const SIZE = 20, GAP = 2 * 60 * 60 * 1000;
export function conversations(data, blocked = []) {
  const ids = new Set(blocked.map((p) => p.user_id));
  const names = blocked.flatMap((p) => [p.display_name, p.username]);
  const out = [];
  const count = { text: 0, kept: 0, private: 0 };
  let cur = null, last = 0;
  const close = () => { if (cur && cur.lines.length > 1 && cur.lines.reduce((n, l) => n + l.text.length, 0) >= 40) { out.push({ ts: cur.ts, body: joinBody(cur.lines) }); count.kept += cur.lines.length; } cur = null; };
  for (const m of data.messages) {
    const id = Number(/^user(\d+)$/.exec(m.from_id || "")?.[1]);
    const text = flat(m.text).replace(/\s+/g, " ").trim();
    if (m.type !== "message" || !id || !m.from || !text || text.startsWith("/") || m.forwarded_from) continue;
    count.text++;
    const ts = Number(m.date_unixtime) * 1000;
    if (cur && (ts - last > GAP || cur.lines.length >= SIZE)) close();
    last = ts;
    if (isPrivate(text)) { count.private++; continue; }
    if (ids.has(id) || namesPerson(text, names) || !/[\p{L}\p{N}]{3}/u.test(text)) continue;
    cur ??= { ts, lines: [] };
    cur.lines.push({ id, text: text.slice(0, 220) });
  }
  close();
  return { list: out, count };
}

// Words found in many conversations say nothing about a topic ("ra", "movie"), so the search skips them.
export function commonWords(list, share = 0.02, max = 2000) {
  const df = new Map();
  for (const c of list) for (const w of new Set(c.body.replace(/^\d+: /gm, "").toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) || [])) df.set(w, (df.get(w) || 0) + 1);
  return [...df].filter(([, n]) => n > Math.max(3, list.length * share)).sort((a, b) => b[1] - a[1]).slice(0, max).map(([w]) => w);
}

const q = (s) => "'" + String(s).replace(/\0/g, "").replace(/'/g, "''") + "'";
export function toSql(list, chatId, firstRow) {
  const out = [];
  let rows = [], size = 0;
  const flush = () => { if (rows.length) out.push(`INSERT INTO old_chat (rowid, body, chat_id, ts) VALUES ${rows.join(",")};`); rows = []; size = 0; };
  list.forEach((c, i) => {
    const r = `(${firstRow + i},${q(c.body)},${chatId},${c.ts})`;
    const n = Buffer.byteLength(r) + 1;
    if (size + n > 80000) flush(); // one statement may be at most 100 KB
    rows.push(r);
    size += n;
  });
  flush();
  return out.join("\n");
}

const jsonPart = (out) => JSON.parse(out.slice(out.search(/^\[\s*$/m)));

function main() {
  const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
  const args = process.argv.slice(2);
  const maxAt = args.indexOf("--max");
  const max = maxAt >= 0 ? Number(args[maxAt + 1]) : 20000;
  const file = args.find((a, i) => !a.startsWith("--") && !(maxAt >= 0 && i === maxAt + 1));
  if (!file || !(max > 0)) throw new Error('Usage: node tools/import-memory.mjs "path\\to\\result.json" [--check] [--max 20000]');
  // With --file, wrangler prints progress lines before the JSON.
  const d1 = (...a) => jsonPart(execFileSync(process.execPath, [path.join(root, "node_modules/wrangler/bin/wrangler.js"), "d1", "execute", "witty-bot-db", "--remote", "--json", "--yes", ...a], { cwd: root, encoding: "utf8", maxBuffer: 1e8, stdio: ["ignore", "pipe", "pipe"] }));
  const data = JSON.parse(fs.readFileSync(file, "utf8"));
  if (!Array.isArray(data?.messages)) throw new Error("This isn't a single-chat export.");
  const people = d1("--command", "SELECT chat_id, user_id, display_name, username, no_learn FROM people")[0].results;
  const chatId = people.map((p) => p.chat_id).find((c) => c === Number(`-100${data.id}`) || c === -data.id);
  if (!chatId) throw new Error("This export is not from a group the bot is in.");
  const { list, count } = conversations(data, people.filter((p) => p.chat_id === chatId && p.no_learn));
  console.log(`${count.text} text messages: ${count.kept} kept in ${list.length} conversations, ${count.private} removed as private, ${count.text - count.kept - count.private} too short to be useful.`);
  if (args.includes("--check")) return;

  const done = d1("--command", "SELECT COALESCE(MAX(rowid), 0) AS n FROM old_chat")[0].results[0].n;
  const part = list.slice(done, done + max);
  if (!part.length) return console.log("Everything is already uploaded.");
  const tmp = path.join(root, "old-chat.local.sql");
  try {
    const meta = `INSERT INTO settings (key, value) VALUES ('old_common:${chatId}', ${q(JSON.stringify(commonWords(list)))}), ('old_count', '${list.slice(0, done + part.length).reduce((n, c) => n + c.body.split("\n").length, 0)}') ON CONFLICT (key) DO UPDATE SET value = excluded.value;`;
    fs.writeFileSync(tmp, toSql(part, chatId, done + 1) + "\n" + meta + "\n");
    const r = d1("--file", tmp);
    console.log(`Uploaded ${part.length} conversations (${done + part.length} of ${list.length}).`, JSON.stringify(r[0]?.meta || r[0]?.results || {}).slice(0, 400));
  } finally {
    fs.rmSync(tmp, { force: true });
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { main(); } catch (e) { console.error("Stopped: " + String(e.stdout || e.message).slice(0, 600)); process.exitCode = 1; }
}
