// Reminders: "/remind 8pm call mom", or "@bot remind us tomorrow 9am to book tickets". No AI needed.
import { tg, escapeHtml } from "./telegram.js";
import { IST, CENTRAL, SYDNEY, partsIn, zoned } from "./time.js";

export const MAX_PENDING = 20; // per person per chat
const MIN = 60 * 1000, HOUR = 60 * MIN, DAY = 24 * HOUR;
const ZONES = {
  ist: IST, india: IST, cst: CENTRAL, cdt: CENTRAL, ct: CENTRAL, central: CENTRAL,
  est: "America/New_York", edt: "America/New_York", et: "America/New_York", eastern: "America/New_York",
  pst: "America/Los_Angeles", pdt: "America/Los_Angeles", pt: "America/Los_Angeles", pacific: "America/Los_Angeles",
  mst: "America/Denver", mdt: "America/Denver", mt: "America/Denver", mountain: "America/Denver",
  gmt: "Europe/London", bst: "Europe/London", uk: "Europe/London", utc: "UTC",
  // Australia. AEDT (summer) and AEST (winter) are the same zone: daylight saving is handled.
  aedt: SYDNEY, aest: SYDNEY, aet: SYDNEY, sydney: SYDNEY, melbourne: SYDNEY, canberra: SYDNEY, australia: SYDNEY, aus: SYDNEY,
  acdt: "Australia/Adelaide", acst: "Australia/Adelaide", adelaide: "Australia/Adelaide",
  awst: "Australia/Perth", perth: "Australia/Perth", brisbane: "Australia/Brisbane",
};
export function parseZone(s) {
  const k = String(s || "").trim().toLowerCase();
  if (ZONES[k]) return ZONES[k];
  if (!k.includes("/")) return null;
  try { return new Intl.DateTimeFormat("en-US", { timeZone: s.trim() }).resolvedOptions().timeZone; } catch { return null; }
}

const UNIT = { m: MIN, min: MIN, mins: MIN, minute: MIN, minutes: MIN, nimishalu: MIN, h: HOUR, hr: HOUR, hrs: HOUR, hour: HOUR, hours: HOUR, ganta: HOUR, gantalu: HOUR, d: DAY, day: DAY, days: DAY, roju: DAY, rojulu: DAY, week: 7 * DAY, weeks: 7 * DAY };
const units = Object.keys(UNIT).sort((a, b) => b.length - a.length).join("|");
const span = `\\d+(?:\\.\\d+)?\\s*(?:${units})\\b(?:\\s*(?:and\\s+)?\\d+\\s*(?:${units})\\b)?`;
const WEEKDAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const month = `(?:${MONTHS.join("|")})[a-z]*`;

// Finds a time in the text. Returns { at, text } (text without the time words), or null.
export function parseWhen(input, tz = CENTRAL, now = Date.now()) {
  let s = ` ${String(input).replace(/\s+/g, " ")} `;
  const take = (re) => {
    const m = s.match(re);
    if (m) s = s.replace(m[0], " ");
    return m;
  };
  const done = (at) => (Number.isFinite(at) && at > now + 20 * 1000 && at < now + 366 * DAY ? { at, text: tidy(s) } : null);

  // "in 20 min", "after 2 hours", "10 min lo", or a leading "20m ..."
  const rel = take(new RegExp(`\\b(?:in|after)\\s+(?:an?\\s+(hour|day|week|minute)\\b|(${span}))`, "i")) || take(new RegExp(`()\\b(${span})\\s+(?:lo|tarvata|taruvata|tharvatha)\\b`, "i")) || take(new RegExp(`^()\\s*(${span})`, "i"));
  if (rel) {
    if (rel[1]) return done(now + UNIT[rel[1].toLowerCase()]);
    let ms = 0;
    for (const [, n, u] of rel[2].matchAll(new RegExp(`(\\d+(?:\\.\\d+)?)\\s*(${units})\\b`, "gi"))) ms += Number(n) * UNIT[u.toLowerCase()];
    return done(now + ms);
  }

  // Clock time first ("8pm", "8:30 pm IST", "20:15", "at 8"), then the day.
  const zone = `(?:\\s*(${Object.keys(ZONES).filter((z) => !["et", "pt", "mt", "ct", "uk", "india"].includes(z)).join("|")}|[ECMP]T)\\b)?`;
  const clock = take(new RegExp(`\\b(?:at\\s+)?(\\d{1,2})(?:[:.](\\d{2}))?\\s*(am|pm)\\b${zone}`, "i")) || take(new RegExp(`\\b(?:at\\s+)?(\\d{1,2}):(\\d{2})()\\b${zone}`, "i")) || take(new RegExp(`\\bat\\s+(\\d{1,2})()()\\b${zone}`, "i"));
  if (clock?.[4]) tz = parseZone(clock[4]) || tz;
  const today = partsIn(tz, now);
  const day = {};
  let m;
  if (take(/\b(?:today|ivala|ee ?roju|eeroju)\b/i)) day.add = 0;
  else if (take(/\b(?:day after tomorrow|ellundi)\b/i)) day.add = 2;
  else if (take(/\b(?:tomorrow|tmrw|tmr|repu)\b/i)) day.add = 1;
  else if (take(/\b(?:tonight|ee ?ratri)\b/i)) Object.assign(day, { add: 0, night: true });
  else if ((m = take(new RegExp(`\\b(?:on\\s+)?(\\d{1,2})(?:st|nd|rd|th)?\\s+(${month})\\b`, "i")))) Object.assign(day, { d: +m[1], m: MONTHS.indexOf(m[2].slice(0, 3).toLowerCase()) + 1 });
  else if ((m = take(new RegExp(`\\b(?:on\\s+)?(${month})\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b`, "i")))) Object.assign(day, { d: +m[2], m: MONTHS.indexOf(m[1].slice(0, 3).toLowerCase()) + 1 });
  else if ((m = take(/\b(?:on\s+|next\s+)?(sun|mon|tue|wed|thu|fri|sat)(?:day|sday|nesday|rsday|urday|s|rs)?\b/i))) {
    const wd = new Date(Date.UTC(today.year, today.month - 1, today.day)).getUTCDay();
    day.add = (WEEKDAYS.indexOf(m[1].toLowerCase()) - wd + 7) % 7;
    day.weekly = true;
  }
  const hasDay = day.add != null || day.d != null;
  if (!clock && !hasDay) return null;

  let hour = clock ? Number(clock[1]) : day.night ? 20 : 9;
  const minute = clock ? Number(clock[2] || 0) : 0;
  const ap = clock?.[3]?.toLowerCase();
  if (hour > (ap ? 12 : 23) || minute > 59 || (ap && hour === 0)) return null;
  if (ap) hour = (hour % 12) + (ap === "pm" ? 12 : 0);
  const loose = clock && !ap && !clock[2] && hour >= 1 && hour <= 12; // "at 8": am or pm?
  if (loose && day.night) hour = hour === 12 ? 24 : hour + 12;
  else if (loose && hasDay && hour < 7) hour += 12; // "tomorrow at 5" = 5 PM

  const at = (add = 0) => (day.d ? zoned(tz, today.year + add, day.m, day.d, hour, minute) : zoned(tz, today.year, today.month, today.day + (day.add || 0) + add, hour, minute));
  let t = at();
  if (loose && !hasDay) {
    // Next time the clock shows that number.
    const base = hour % 12;
    t = [0, 12, 24, 36].map((h) => zoned(tz, today.year, today.month, today.day, base + h, 0)).find((x) => x > now);
  } else if (t <= now && !hasDay) t = at(1);
  else if (t <= now && day.weekly) t = at(7);
  else if (t <= now && day.d) t = at(1);
  const r = done(t);
  return r && { ...r, tz };
}

function tidy(s) {
  return s
    .replace(/\b(?:please|pls|plz)\b/gi, " ")
    .replace(/\b(?:can you\s+|set (?:a )?)?remind(?:er)?\b(?:\s+(?:me|us|everyone|all|for))?/i, " ")
    .replace(/\b(?:gurthu|gurtu)\s*(?:che\w*|pett\w*)(?:\s+ra)?/i, " ")
    .replace(/\s+/g, " ").trim()
    .replace(/^(?:to|that|about|ki|ku|[-:,])\s+/i, "").replace(/[\s,:-]+$/, "").slice(0, 300);
}

export const REMIND = /\bremind (?:me|us|everyone|all|@\w+)\b|\b(?:set|pettu) (?:a )?reminder\b|\breminder (?:set|pettu|petti)\b|\b(?:gurthu|gurtu) ?(?:che(?:y|yy|s)\w*|pettu)\b/i;

const show = (tz, ms) => new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(new Date(ms));
// "AEDT" in summer, "AEST" in winter; "EST", "BST" and so on, in the abbreviation people there use.
export function zoneLabel(tz, ms = Date.now()) {
  if (tz === CENTRAL) return "Central";
  if (tz === IST) return "IST";
  const locale = tz.startsWith("Australia/") ? "en-AU" : tz.startsWith("Europe/") ? "en-GB" : "en-US";
  const name = new Intl.DateTimeFormat(locale, { timeZone: tz, timeZoneName: "short" }).formatToParts(new Date(ms)).find((p) => p.type === "timeZoneName")?.value;
  return name || tz.split("/").pop().replace(/_/g, " ");
}
// Every side of the group sees its own time: Central and IST, plus any zone members set (AEDT and so on).
export const showTime = (ms, zones = []) => [...new Set([CENTRAL, IST, ...zones.filter(Boolean)])].map((tz) => `${show(tz, ms)} ${zoneLabel(tz, ms)}`).join(" / ");

export const REMINDERS = {
  async add(db, r) {
    const { results } = await db.prepare("SELECT COUNT(*) AS n FROM reminders WHERE chat_id = ?1 AND user_id = ?2 AND sent = 0").bind(r.chatId, r.userId).all();
    if (results[0].n >= MAX_PENDING) return false;
    await db.prepare("INSERT INTO reminders (chat_id, thread_id, user_id, user_name, text, at) VALUES (?1, ?2, ?3, ?4, ?5, ?6)").bind(r.chatId, r.threadId, r.userId, r.userName, r.text, r.at).run();
    return true;
  },
  // The time zones members of this chat have set with /timezone.
  async zones(db, chatId) {
    try {
      return ((await db.prepare("SELECT DISTINCT tz FROM people WHERE chat_id = ?1 AND tz IS NOT NULL").bind(chatId).all()).results || []).map((r) => r.tz);
    } catch {
      return [];
    }
  },
  async list(db, chatId) {
    return (await db.prepare("SELECT * FROM reminders WHERE chat_id = ?1 AND sent = 0 ORDER BY at, id LIMIT 20").bind(chatId).all()).results || [];
  },
  async remove(db, id) {
    await db.prepare("DELETE FROM reminders WHERE id = ?1").bind(id).run();
  },

  // Called every minute.
  async sendDue(env, now = Date.now()) {
    if (!env.DB) return 0;
    const { results } = await env.DB.prepare("SELECT * FROM reminders WHERE sent = 0 AND at <= ?1 ORDER BY at LIMIT 10").bind(now).all();
    let n = 0;
    for (const r of results || []) {
      // Claim it first so two overlapping runs can't both send.
      const claim = await env.DB.prepare("UPDATE reminders SET sent = 1 WHERE id = ?1 AND sent = 0").bind(r.id).run();
      if (!claim?.meta?.changes) continue;
      const sent = await tg(env, "sendMessage", {
        chat_id: r.chat_id,
        ...(r.thread_id ? { message_thread_id: r.thread_id } : {}),
        text: `⏰ <a href="tg://user?id=${r.user_id}">${escapeHtml(r.user_name)}</a>, reminder: ${escapeHtml(r.text)}`,
        parse_mode: "HTML",
      }).catch(() => null);
      if (sent?.ok) n++;
      else {
        // Try again for an hour, unless Telegram says the chat is gone.
        const gone = sent?.error_code === 400 || sent?.error_code === 403 || now - r.at > HOUR;
        await env.DB.prepare("UPDATE reminders SET sent = ?2 WHERE id = ?1").bind(r.id, gone ? -1 : 0).run();
      }
    }
    return n;
  },
  async cleanUp(db, now = Date.now()) {
    if (db) await db.prepare("DELETE FROM reminders WHERE sent != 0 AND at < ?1").bind(now - 7 * DAY).run();
  },
};
