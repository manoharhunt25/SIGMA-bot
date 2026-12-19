// Memes people add themselves: /meme in Telegram, or the bulk-add box on the dashboard.
// The AI fills in source, language and moods, so people only type the line (and optionally
// "- when to use it"). Saved in D1, so new memes work at once, no deploy.
import { MEMES, MOOD_WORDS, detectMoods, detectLanguage } from "./memes.js";
import { askLLM } from "./llm.js";
import { recordCalls } from "./usage.js";

export const MAX_LINE = 200;
export const MAX_BATCH = 50;
export const DAILY_LIMIT = 20; // per person, via /meme
const MOODS = Object.keys(MOOD_WORDS);
const LANGS = new Set(["te", "hi", "en", "any"]);
const keyOf = (line) => line.toLowerCase().replace(/\s+/g, " ").trim();
const BUILT_IN = new Set(MEMES.map((m) => keyOf(m[0])));

// "Thaggedhe Le - when someone refuses to back down" -> { line, when }
export function parseLine(raw) {
  let s = String(raw || "").replace(/^\s*(?:[-*•]|\d+[.)])\s+/, "").replace(/\s+/g, " ").trim();
  let when = "";
  const bar = s.indexOf(" | ");
  const dash = s.lastIndexOf(" - ");
  const cut = bar > 0 ? bar : dash > 0 ? dash : -1;
  if (cut > 0) {
    when = s.slice(cut + 3).trim();
    s = s.slice(0, cut).trim();
  }
  s = s.replace(/^["“'](.*)["”']$/, "$1").trim();
  return { line: s.slice(0, MAX_LINE), when: when.slice(0, 120) };
}

export function parseBatch(text) {
  const seen = new Set();
  return String(text || "")
    .split(/\r?\n/)
    .map(parseLine)
    .filter((x) => x.line.length >= 2 && !seen.has(keyOf(x.line)) && seen.add(keyOf(x.line)))
    .slice(0, MAX_BATCH);
}

// Best guess without AI (used if the AI is down or returns junk).
export function guessTags({ line, when }) {
  const moods = Object.entries(detectMoods(`${line} ${when}`)).sort((a, b) => b[1] - a[1]).map(([m]) => m).slice(0, 3);
  const lang = detectLanguage(line);
  return { line, source: "group", lang: lang === "any" && /^[\x00-\x7f]+$/.test(line) ? "en" : lang, moods: moods.length ? moods : ["chill", "roast"], when: when || "when it fits the moment" };
}

function clean(item, fallback) {
  const moods = String(Array.isArray(item?.moods) ? item.moods.join(" ") : item?.moods || "")
    .toLowerCase()
    .split(/[\s,]+/)
    .filter((m, i, a) => MOODS.includes(m) && a.indexOf(m) === i)
    .slice(0, 4);
  return {
    line: fallback.line,
    source: String(item?.source || fallback.source || "group").slice(0, 60),
    lang: LANGS.has(item?.lang) ? item.lang : fallback.lang,
    moods: moods.length ? moods : fallback.moods,
    when: String(item?.when || fallback.when).slice(0, 120),
  };
}

// AI tags a batch in one call. Never throws: falls back to the keyword guess per line.
export async function tagMemes(env, items) {
  if (!items.length) return [];
  const guesses = items.map(guessTags);
  const stats = {};
  let parsed = [];
  try {
    const prompt = [
      {
        role: "system",
        content:
          `You tag memes for a funny Telegram group bot (Telugu, Hindi and English, written in English letters).\n` +
          `For EACH numbered input return one object: {"source","lang","moods","when"}.\n` +
          `- source: the movie/show/person it is from (e.g. "Pokiri", "The Office"), "viral meme", or "group inside joke" if unknown. Never invent a movie.\n` +
          `- lang: "te" Telugu, "hi" Hindi, "en" English, "any" if it works for all.\n` +
          `- moods: 1-4 from exactly this list: ${MOODS.join(", ")}.\n` +
          `- when: when to use it, max 10 words (keep the user's hint if given).\n` +
          `Reply with ONLY a JSON array, same order and length as the input. No commentary.`,
      },
      { role: "user", content: items.map((x, i) => `${i + 1}. ${x.line}${x.when ? `  (hint: ${x.when})` : ""}`).join("\n") },
    ];
    const text = await askLLM(env, prompt, stats);
    const json = text?.match(/\[[\s\S]*\]/)?.[0];
    if (json) parsed = JSON.parse(json);
  } catch (e) {
    console.error("meme tagging failed", e);
  }
  if (env.DB && stats.calls?.length) await recordCalls(env.DB, stats.calls, "meme").catch(() => {});
  return items.map((x, i) => ({ ...clean(Array.isArray(parsed) ? parsed[i] : null, guesses[i]), tagged: Array.isArray(parsed) && !!parsed[i] }));
}

export async function addMemes(db, tagged, by = {}) {
  const added = [], skipped = [];
  const now = Date.now();
  for (const m of tagged) {
    const key = keyOf(m.line);
    if (BUILT_IN.has(key)) { skipped.push({ line: m.line, why: "already in the built-in bank" }); continue; }
    const r = await db
      .prepare(`INSERT OR IGNORE INTO memes (line, line_key, source, lang, moods, use_when, added_by, added_by_name, chat_id, ts)
                VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)`)
      .bind(m.line, key, m.source, m.lang, m.moods.join(" "), m.when, by.id ?? null, by.name ?? null, by.chatId ?? null, now)
      .run();
    if (r.meta?.changes) added.push(m);
    else skipped.push({ line: m.line, why: "already added" });
  }
  cache = null;
  return { added, skipped };
}

export async function listMemes(db, limit = 500) {
  const r = await db.prepare("SELECT id, line, source, lang, moods, use_when, added_by, added_by_name, ts FROM memes ORDER BY id DESC LIMIT ?1").bind(limit).all();
  return r.results || [];
}

export async function countToday(db, userId, now = Date.now()) {
  const r = await db.prepare("SELECT COUNT(*) AS n FROM memes WHERE added_by = ?1 AND ts > ?2").bind(userId, now - 864e5).all();
  return r.results?.[0]?.n ?? 0;
}

export async function findMeme(db, text) {
  const key = keyOf(parseLine(text).line);
  const r = await db.prepare("SELECT id, line, added_by FROM memes WHERE line_key = ?1 OR line_key LIKE ?2 ORDER BY line_key = ?1 DESC, id DESC LIMIT 1").bind(key, key + "%").all();
  return r.results?.[0] || null;
}

export async function removeMeme(db, id) {
  const r = await db.prepare("DELETE FROM memes WHERE id = ?1").bind(id).run();
  cache = null;
  return !!r.meta?.changes;
}

// Saved memes in the same shape as meme-bank.js entries, cached for a minute per worker.
let cache = null;
export async function customMemes(db) {
  if (!db) return [];
  if (cache && Date.now() - cache.at < 60e3) return cache.list;
  try {
    const rows = await listMemes(db, 2000);
    cache = { at: Date.now(), list: rows.map((r) => [r.line, r.source || "group", r.lang, r.moods, r.use_when || "when it fits", true]) };
    return cache.list;
  } catch {
    return []; // table not migrated yet: built-in bank still works
  }
}

export const builtInCount = MEMES.length;
