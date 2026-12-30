// Makes the bot text like a person in the group: short bursts instead of paragraphs, an emoji reaction
// when words aren't needed, none of the usual "AI" giveaways, and a sense of what time it is.
// All of it is plain code: no extra AI calls.

const EMOJI = /\p{Extended_Pictographic}/gu;

// Removes the habits that make a reply read as machine-written. Works line by line; never empties a reply.
export function humanize(text) {
  const original = String(text || "").trim();
  const lines = original.split(/\n+/).map(cleanLine).filter(Boolean);
  const out = capEmoji(lines.join("\n")).trim();
  return out || original;
}

function cleanLine(line) {
  let s = line.trim();
  s = s.replace(/^["“](.+)["”]$/, "$1"); // the whole reply wrapped in quotes
  // A sentence about being an AI or a language model (the persona covers being a bot, in its own words).
  s = s.split(/(?<=[.!?])\s+/).filter((x) => !/\bas an ai\b|\blanguage model\b|\bi'?m (?:just )?an ai\b/i.test(x)).join(" ");
  s = s.replace(/^(?:haha+|hehe+|ah+|oh+|well|ooh+|wow)[,!.]+\s+(?=\S)/i, ""); // "Haha, ..." / "Ah, ..." openers
  s = s.replace(/\s*[—–]\s*/g, ", "); // long dashes: nobody types them in a group chat
  s = s.replace(/;(?![)(])\s*/g, ", "); // semicolons, but keep ;) winks
  s = s.replace(/(^|\s)#[a-z]\w*/gi, "$1"); // #hashtags
  // Tail questions a helpful assistant ends with.
  s = s.replace(/\s*(?:what do you think|anything else|thoughts|need anything else|how about you|(?:want me to|shall i|should i) [^?]{0,40})\?\s*$/i, "");
  s = s.replace(/(?<![.\s])\.$/, ""); // a single full stop at the end of a chat line
  return s.replace(/\s{2,}/g, " ").replace(/^[,\s]+|[,\s]+$/g, "").trim();
}

// At most two different emoji per reply (repeats of the same one, like 😂😂, are fine).
function capEmoji(text) {
  const kept = new Set();
  return text.replace(EMOJI, (e) => {
    if (kept.has(e)) return e;
    if (kept.size < 2) return kept.add(e), e;
    return "";
  }).replace(/ {2,}/g, " ");
}

// A reply -> 1 to 3 messages, sent one after another like quick texts. Each line the AI wrote is a message;
// one long line with several sentences is split too.
export function bursts(text, max = 3) {
  let parts = String(text || "").split(/\n+/).map((l) => l.trim()).filter(Boolean);
  if (parts.length === 1 && parts[0].length > 90) {
    const sentences = parts[0].split(/(?<=[.!?])\s+/);
    if (sentences.length > 1) {
      const half = Math.ceil(sentences.length / 2);
      parts = [sentences.slice(0, half).join(" "), sentences.slice(half).join(" ")];
    }
  }
  if (parts.length > max) parts = [...parts.slice(0, max - 1), parts.slice(max - 1).join(" ")];
  return parts.length ? parts : [String(text || "")];
}

// How long a person takes to type the next short message (ms). pace 0 turns it off (tests).
export const typingPause = (part, pace = 1) => Math.round(Math.min(2200, 500 + 35 * String(part).length) * pace);

// Messages that need an emoji, not words: laughing at the bot, thanks, "ok". Returns the reaction or null.
// Only emoji Telegram allows bots to react with (😂 and 💀 are not on that list).
const LAUGH = /^(?:[\s😂🤣😆😹💀]+|(?:ha|he|hi){2,}\w*|(?:lol|lmao|lmfao|rofl)+|e?pp?u?dhu? navvu\w*)\W*$/iu;
const THANKS = /^(?:thanks?|thank (?:you|u)|thx|tq|ty|tnx|super|nice|good one|thopu|keka|mass|awesome|❤️?|😍|🔥+)\W*$/iu;
const OKAY = /^(?:ok|okay|okk+|kk|done|sare|sari|sarle|accha|achha|thik hai|hmm+|👍)\W*$/iu;
export function quickReaction(text) {
  // "thanks ra", "lol mawa": a friendly word at the end doesn't change the meaning.
  const t = String(text || "").trim().replace(/\s+(?:ra+|mawa|mama|bro|bhai|da|anna|yaar|bot|sigma)\W*$/i, "");
  if (!t || t.length > 25) return null;
  if (/^k+\W*$/i.test(t)) return "🗿"; // one-letter "k": the bot can't stand those
  if (LAUGH.test(t)) return "🤣";
  if (THANKS.test(t)) return "❤";
  if (OKAY.test(t)) return "👍";
  return null;
}
// Takes a slot (settings table) at most once per gapMs. True when this call got it.
export async function claim(db, key, gapMs, now = Date.now()) {
  const r = await db.prepare("INSERT INTO settings (key, value) VALUES (?1, ?2) ON CONFLICT (key) DO UPDATE SET value = excluded.value WHERE CAST(settings.value AS INTEGER) < ?3").bind(key, String(now), now - gapMs).run();
  return !!r?.meta?.changes;
}
export const isLaugh = (text) => String(text || "").trim().length <= 25 && LAUGH.test(String(text || "").trim());

// What time it is for the group (most are in India, some in the US), and how that should feel.
export function timeNote(now = Date.now()) {
  const at = (tz, opts) => new Intl.DateTimeFormat("en-US", { timeZone: tz, ...opts }).format(now);
  const hour = Number(at("Asia/Kolkata", { hour: "numeric", hourCycle: "h23" }));
  const day = at("Asia/Kolkata", { weekday: "long" });
  const ist = at("Asia/Kolkata", { hour: "numeric", minute: "2-digit" }).toLowerCase();
  const us = at("America/Chicago", { hour: "numeric", minute: "2-digit" }).toLowerCase();
  const vibe =
    hour < 5 ? "late night in India: sleepy, lazy, shorter replies; tease anyone still awake"
    : hour < 10 ? "morning in India: slow start, chai energy"
    : hour < 17 ? "working hours in India: people are half-busy, keep it quick"
    : hour < 22 ? "evening in India: everyone's free, best time for banter"
    : "night in India: winding down";
  const weekend = /Saturday|Sunday/.test(day) ? " It's the weekend." : "";
  return `TIME NOW: ${day} ${ist} IST (${us} in Central US). ${vibe}.${weekend} Let it colour your tone only when it fits; never announce the time.`;
}
