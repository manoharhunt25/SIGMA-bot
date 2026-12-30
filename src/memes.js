// Smart meme bank: works out the chat's mood and picks the few memes that fit.
// The memes themselves live in meme-bank.js - edit that file to add more.
import { MEMES } from "./meme-bank.js";
export { MEMES };

// Words that signal each mood (English + romanized Telugu + Hindi). Lowercase.
export const MOOD_WORDS = {
  hype: ["lets go", "let's go", "fire", "mass", "finally", "🔥", "hype", "pumped", "excited", "superb", "keka", "adhurs", "zabardast", "jai"],
  win: ["won", "win", "passed", "selected", "placed", "offer", "promotion", "success", "cleared", "gelichanu", "gelicham", "jeet", "jeeta", "got the job", "new job", "job vachindi", "naukri mil", "hike vachindi"],
  fail: ["fail", "failed", "lost", "rejected", "backlog", "mistake", "ruined", "flop", "oops", "messed up", "poyindi", "dobbindi", "gaya", "barbaad", "chedipoyindi", "screwed"],
  sad: ["sad", "cry", "crying", "depressed", "alone", "hurt", "miss you", "dukh", "badha", "edupu", "😭", "😢", "lonely", "heartbroken"],
  roast: ["roast", "insult", "noob", "lazy", "bakra", "savage", "burn", "tease", "pakka waste", "bokka"],
  boast: ["i am the", "best", "king", "boss", "style", "flex", "swag", "look at me", "legend", "goat", "main hi"],
  money: ["money", "paisa", "paise", "salary", "rent", "broke", "emi", "loan", "crypto", "stock", "rupees", "dabbulu", "kharcha", "treat", "bill", "upi"],
  work: ["office", "meeting", "manager", "monday", "deadline", "work", "job", "wfh", "appraisal", "standup", "kaam", "pani", "client", "overtime", "hike"],
  exam: ["exam", "test", "marks", "result", "study", "studying", "college", "semester", "assignment", "viva", "padhai", "chaduvu", "chadavali", "gpa", "cgpa"],
  sleep: ["late", "sleep", "sleeping", "wake", "woke", "alarm", "nidra", "neend", "nap", "padukunna", "so gaya", "absent", "ghost"],
  food: ["food", "biryani", "hungry", "eat", "ate", "dinner", "lunch", "breakfast", "chai", "tea", "pizza", "tinnava", "tinnanu", "khana", "aakali", "bhook", "paradise", "maggi", "treat"],
  love: ["crush", "love", "girlfriend", "boyfriend", " gf", " bf", "date", "propose", "single", "married", "shaadi", "pelli", "prema", "pyaar", "❤️", "😍", "rizz"],
  mystery: ["who did", "who ate", "who took", "why", "secret", "mystery", "kaun", "evaru", "enduku", "kyun", "suspense", "what happened"],
  confused: ["confused", "huh", "logic", "???", "ardham", "samajh nahi", "what?", "enti idhi", "kya bakwas", "makes no sense"],
  waiting: ["waiting", "wait", "still", "kab", "eppudu", "delay", "coming soon", "trailer", "release", "update", "inka"],
  party: ["party", "dance", "celebrate", "weekend", "trip", "drinks", "outing", "function", "birthday", "goa", "night out", "treat"],
  fight: ["fight", "challenge", "dare", "bet", "fan war", "fanwar", " vs ", "fans", "hero", "beat", "thrash", "gola", "panchayat"],
  plans: ["how many", "who all", "who is coming", "coming?", "plan", "evaru vastunnaru", "kitne log", "count", "headcount", "scheme"],
  stress: ["stress", "tension", "pressure", "worried", "panic", "scared", "bayam", "dar", "anxious"],
  chill: ["chill", "relax", "lite", "small thing", "its ok", "it's ok", "no problem", "koi baat nahi", "parledu", "farak"],
  cricket: ["cricket", "match", "ipl", "rcb", "csk", "srh", "kohli", "dhoni", "wicket", "six", "century", "world cup", "toss", "batting", "bowling"],
  tech: ["code", "coding", "bug", "deploy", "laptop", "wifi", "server", "crash", "app", "phone", "update", "internet", "charging", "battery", "python", "error"],
  anime: ["anime", "manga", "naruto", "sasuke", "itachi", "kakashi", "hokage", "jutsu", "sharingan", "dattebayo", "akatsuki", "fairy tail", "natsu", "erza", "nakama", "dragon slayer", "one piece", "luffy", "goku", "dragon ball", "jujutsu", "gojo", "demon slayer", "attack on titan", "eren", "pokemon", "pikachu", "isekai", "otaku", "senpai", "jojo", "death note", "solo leveling", "crunchyroll"],
  hollywood: ["hollywood", "marvel", "avengers", "thanos", "batman", "joker", "star wars", "harry potter", "netflix", "series", "season", "episode", "trailer", "dc", "spider-man", "iron man", "disney", "pixar", "sitcom", "imdb"],
  gym: ["gym", "workout", "diet", "weight", "protein", "fitness", "abs", "cardio", "lift", "running", "fat"],
  commit: ["promise", "commit", "pakka", "sure", "definitely", "confirm", "guarantee", "word"],
};

const TE = ["ra", "enti", "ela", "ledu", "undi", "chey", "nenu", "nuvvu", "kada", "emaindi", "ayyo", "vachindi", "cheppu", "anna", "babu", "bagundi", "inka", "vellu"];
const HI = ["hai", "kya", "nahi", "bhai", "yaar", "mera", "kuch", "hoga", "kar", "tha", "kaise", "accha", "acha", "bol", "abhi", "kyun", "bhi"];

const pad = (s) => ` ${String(s || "").toLowerCase().replace(/\s+/g, " ")} `;
// Plain words match at a word start (short ones as whole words, so "dar" doesn't hit "order";
// longer ones as prefixes, so "fail" hits "failed"). Phrases and emoji match anywhere.
// Plain string search: building a pattern per word cost more processor time than the free plan likes.
const letter = (c) => c >= 97 && c <= 122; // NaN (start or end of the text) is not a letter
function has(text, w) {
  let i = text.indexOf(w);
  if (i < 0 || !/^[a-z']+$/.test(w)) return i >= 0;
  for (; i >= 0; i = text.indexOf(w, i + 1)) {
    if (!letter(text.charCodeAt(i - 1)) && (w.length > 4 || !letter(text.charCodeAt(i + w.length)))) return true;
  }
  return false;
}
const hits = (text, words) => words.reduce((n, w) => n + (has(text, w) ? 1 : 0), 0);
// Small deterministic hash so the same message always picks the same memes (testable), but
// different messages get different tie-breaks.
function hash(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0) / 4294967296;
}

// Which moods is the chat in right now? The message being answered counts 3x the recent chat.
export function detectMoods(message, recent = []) {
  const now = pad(message), before = pad(recent.join(" \n "));
  const scores = {};
  for (const [mood, words] of Object.entries(MOOD_WORDS)) {
    const s = hits(now, words) * 3 + Math.min(3, hits(before, words));
    if (s) scores[mood] = s;
  }
  return scores;
}

export function detectLanguage(text) {
  const t = pad(text), te = hits(t, TE), hi = hits(t, HI);
  return te > hi ? "te" : hi > te ? "hi" : "any";
}

// Picks the n memes that best fit the moment. Skips lines the bot already used in recent chat.
// Only memes that actually fit the mood are offered: none fit = none offered (no forced references).
export function pickMemes(message, recent = [], n = 3, bank = MEMES) {
  const moods = detectMoods(message, recent);
  const lang = detectLanguage(`${message} ${recent.slice(-4).join(" ")}`);
  const used = pad(recent.join(" "));
  const said = pad(message);
  const scored = bank
    .map((m) => {
      const [line, src, l, tags] = m;
      let score = tags.split(/\s+/).reduce((s, t) => s + (moods[t] || 0), 0);
      // They named the exact movie/show/actor ("naruto", "breaking bad"): its lines go first.
      if (named(src, said)) score += 6;
      if (score && (l === lang || l === "any" || (l === "en" && lang === "any"))) score += 1;
      if (score && m[5]) score += 1; // added by the group (/meme or dashboard): their own jokes first
      return { m, score };
    })
    .filter(({ m, score }) => score > 0 && !used.includes(m[0].toLowerCase().slice(0, 14)))
    .map(({ m, score }) => ({ m, score: score + hash(message + m[0]) * 0.9 }))
    .sort((a, b) => b.score - a.score);
  const picked = scored.slice(0, n);
  return { moods: Object.keys(moods).sort((a, b) => moods[b] - moods[a]), memes: picked.map((x) => x.m) };
}

// True when the meme's source (minus filler like "meme", "fans", "films") appears in the message.
const FILLER = /\b(meme|memes|fans|films|the|movie|series|\(.*?\))\b/gi;
const KEYS = new Map();
function named(src, said) {
  let key = KEYS.get(src);
  if (key === undefined) {
    key = src.replace(FILLER, " ").replace(/[^a-z0-9 ]/gi, " ").replace(/\s+/g, " ").trim().toLowerCase();
    if (key.length < 4 || /^(everyday|internet|viral|gaming|office|dev|tech|gym|cricket|hyderabad|slang)/.test(key)) key = "";
    KEYS.set(src, key);
  }
  return !!key && said.includes(" " + key + " ");
}

export function memesText(picked) {
  return picked.memes.map(([line, src, , , when]) => `- "${line}" (${src}) - ${when}`).join("\n");
}
