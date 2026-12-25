// Festival and holiday wishes, sent to every group the bot is in.
// ✏️ Moon-based dates change every year, so they are listed per year. Source: drikpanchang.com (Hindu and
// Telugu calendars, India dates); 2027 was cross-checked with teluguvaari.com. ADD A NEW YEAR before 2029.
import { buildPersona } from "./persona.js";
import { botName as identityName } from "./identity.js";
import { askLLM } from "./llm.js";
import { tg, escapeHtml } from "./telegram.js";
import { recordCalls } from "./usage.js";
import { IST, CENTRAL, partsIn, zoned } from "./time.js";

const HOUR = 60 * 60 * 1000;
// A late wish (outage, deploy) is still sent within this long after its time, never after.
const WINDOW = 14 * HOUR;

// Indian festivals go out at 00:00 IST, which is midday the day before in the US: that is usually the
// date it is celebrated there.
const INDIAN = [
  { id: "bhogi", name: "Bhogi", emoji: "🔥", title: "Bhogi Subhakankshalu!", about: "first day of Sankranti: bonfires with old things, new beginnings", dates: ["2027-01-14", "2028-01-14"] },
  { id: "sankranti", name: "Makara Sankranti", emoji: "🪁", title: "Sankranti Subhakankshalu!", about: "harvest festival: kites, muggulu, ariselu, gobbemmalu, family", dates: ["2027-01-15", "2028-01-15"] },
  { id: "kanuma", name: "Kanuma", emoji: "🐂", title: "Kanuma Subhakankshalu!", about: "day after Sankranti: thanking the cattle, big family lunch", dates: ["2027-01-16", "2028-01-16"] },
  { id: "shivaratri", solemn: true, name: "Maha Shivaratri", emoji: "🔱", title: "Maha Shivaratri Subhakankshalu!", about: "night of Lord Shiva: fasting, staying awake, Om Namah Shivaya", dates: ["2027-03-06", "2028-02-23"] },
  { id: "holi", name: "Holi", emoji: "🎨", title: "Happy Holi!", about: "festival of colours and forgiving old fights", dates: ["2027-03-22", "2028-03-11"] },
  { id: "ugadi", name: "Ugadi", emoji: "🌿", title: "Ugadi Subhakankshalu!", about: "TELUGU NEW YEAR: Ugadi pachadi with six tastes (sweet, sour, bitter...) like life itself, panchangam, mango leaves", years: { 2027: "Sri Plavanga Nama Samvatsaram", 2028: "Sri Keelaka Nama Samvatsaram" }, dates: ["2027-04-07", "2028-03-27"] },
  { id: "ramanavami", solemn: true, name: "Sri Rama Navami", emoji: "🏹", title: "Sri Rama Navami Subhakankshalu!", about: "Lord Rama's birthday: Sita Rama kalyanam, panakam, vadapappu", dates: ["2027-04-15", "2028-04-03"] },
  { id: "hanuman", solemn: true, name: "Hanuman Jayanti", emoji: "🙏", title: "Hanuman Jayanti Subhakankshalu!", about: "Lord Hanuman's birthday (Telugu date): strength, loyalty, devotion", dates: ["2027-05-31", "2028-05-19"] },
  { id: "varalakshmi", solemn: true, name: "Varalakshmi Vratam", emoji: "🪷", title: "Varalakshmi Vratam Subhakankshalu!", about: "worship of Goddess Lakshmi for the family's wellbeing", dates: ["2027-08-13", "2028-08-04"] },
  { id: "rakhi", name: "Raksha Bandhan", emoji: "🧵", title: "Happy Raksha Bandhan!", about: "brothers and sisters: rakhi, sweets, gifts", dates: ["2027-08-17", "2028-08-05"] },
  { id: "janmashtami", name: "Krishna Janmashtami", emoji: "🦚", title: "Krishna Janmashtami Subhakankshalu!", about: "Lord Krishna's birthday: butter, utti kottadam, little Krishnas", dates: ["2027-08-25", "2028-08-13"] },
  { id: "vinayaka", name: "Vinayaka Chavithi", emoji: "🐘", title: "Vinayaka Chavithi Subhakankshalu!", about: "Lord Ganesha: undrallu, mandapams, Ganpati Bappa Morya", dates: ["2027-09-04", "2028-08-23"] },
  { id: "navaratri", name: "Navaratri and Bathukamma", emoji: "🌼", title: "Navaratri & Bathukamma Subhakankshalu!", about: "nine nights of the Goddess begin; Bathukamma flowers in Telangana", dates: ["2027-09-30", "2028-09-19"] },
  { id: "dasara", name: "Dasara (Vijayadashami)", emoji: "🏹", title: "Dasara Subhakankshalu!", about: "victory of good over evil: jammi leaves, new starts, family", dates: ["2027-10-09", "2028-09-27"] },
  { id: "diwali", name: "Diwali (Deepavali)", emoji: "🪔", title: "Deepavali Subhakankshalu! Happy Diwali!", about: "festival of lights: diyas, Lakshmi puja, sweets, crackers", dates: ["2027-10-29", "2028-10-17"] },
  { id: "karthika", solemn: true, name: "Karthika Pournami", emoji: "🌕", title: "Karthika Pournami Subhakankshalu!", about: "full moon of Karthika month: 365 vattulu deepam, Shiva temples", dates: ["2027-11-14", "2028-11-02"] },
].map((f) => ({ ...f, respectful: true }));

// The nth weekday of a month (0 = Sunday).
const nth = (year, month, weekday, n) => 1 + ((weekday - new Date(Date.UTC(year, month - 1, 1)).getUTCDay() + 7) % 7) + (n - 1) * 7;
const fixed = (month, day) => () => [month, day];
const WESTERN = [
  { id: "newyear-in", name: "New Year (India)", emoji: "🎆", title: "Happy New Year!", about: "it just turned midnight in INDIA; the US side of the group is still in last year", tz: IST, on: fixed(1, 1), isNew: true },
  { id: "newyear-us", name: "New Year (US)", emoji: "🥂", title: "Happy New Year, US side!", about: "it just turned midnight in US Central time; India already celebrated hours ago, now everyone is in the new year", tz: CENTRAL, on: fixed(1, 1), isNew: true },
  { id: "july4", name: "4th of July", emoji: "🎇", title: "Happy 4th of July!", about: "US Independence Day: fireworks, BBQ, long weekend", tz: CENTRAL, hour: 9, on: fixed(7, 4) },
  { id: "halloween", name: "Halloween", emoji: "🎃", title: "Happy Halloween!", about: "costumes, candy, spooky jokes", tz: CENTRAL, hour: 9, on: fixed(10, 31) },
  { id: "thanksgiving", name: "Thanksgiving", emoji: "🦃", title: "Happy Thanksgiving!", about: "US holiday: being thankful, big dinner, Black Friday shopping", tz: CENTRAL, hour: 9, on: (y) => [11, nth(y, 11, 4, 4)] },
  { id: "christmas", name: "Christmas", emoji: "🎄", title: "Merry Christmas!", about: "Santa, gifts, plum cake, winter holidays", tz: CENTRAL, on: fixed(12, 25) },
];

// Every festival of a year with the moment its wish goes out. near: only those within 6 days of that time (saves processor time).
export function festivalsOf(year, near = null) {
  const close = (m, d) => near === null || Math.abs(Date.UTC(year, m - 1, d) - near) < 6 * 24 * HOUR;
  const indian = INDIAN.flatMap((f) => f.dates.filter((d) => d.startsWith(`${year}-`) && close(Number(d.slice(5, 7)), Number(d.slice(8)))).map((d) => {
    const [y, m, day] = d.split("-").map(Number);
    return { ...f, key: `${f.id}-${y}`, year: y, month: m, day, at: zoned(IST, y, m, day) };
  }));
  const western = WESTERN.filter((f) => close(...f.on(year))).map((f) => {
    const [m, day] = f.on(year);
    return { ...f, key: `${f.id}-${year}`, year, month: m, day, at: zoned(f.tz, year, m, day, f.hour || 0) };
  });
  return [...indian, ...western].sort((a, b) => a.at - b.at);
}

export function upcomingFestivals(now = Date.now(), n = 8, nearOnly = false) {
  const y = partsIn(IST, now).year;
  return [y, y + 1].flatMap((x) => festivalsOf(x, nearOnly ? now : null)).filter((f) => f.at + 24 * HOUR > now).slice(0, n);
}
export const dueFestivals = (now = Date.now()) => upcomingFestivals(now, 5, true).filter((f) => f.at <= now && now < f.at + WINDOW);
export const LAST_YEAR = Math.max(...INDIAN.flatMap((f) => f.dates.map((d) => Number(d.slice(0, 4)))));

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const festivalDate = (f) => `${f.day} ${MONTHS[f.month - 1]}`;

// One line for the chat prompt, so the bot knows what day it is.
export function festivalNote(now = Date.now()) {
  const near = upcomingFestivals(now, 5, true).filter((f) => f.at - now < 4 * 24 * HOUR);
  if (!near.length) return "";
  return `FESTIVALS NOW: ${near.map((f) => `${f.name} ${f.at <= now ? "is TODAY" : `on ${festivalDate(f)}`} ${f.emoji}`).join(", ")} (mention only if it fits the message)`;
}

export async function writeWish(env, f, stats = {}) {
  const text = await askLLM(env, [
    { role: "system", content: buildPersona((env.BOT_USERNAME || "YourBot").replace(/^@/, ""), { clean: true, name: identityName(env) }) },
    {
      role: "user",
      content: `Write a ${f.name}${f.isNew ? ` ${f.year}` : ""} wish from you to the whole friends' group. About: ${f.about}.\n` +
        `The heading "${f.title}" is added for you, so don't repeat it. 2-3 short lines. ${f.solemn ? "Warm and sincere, NO jokes at all." : "Warm first, then one light, clean, funny line about friends, food, photos or family."} ` +
        `Natural Telugu/English mix in ENGLISH LETTERS only. ` +
        (f.respectful ? `This is a religious festival: be respectful. Never joke about the god, the puja, fasting or beliefs. ` : "") +
        `Don't name or roast anyone, don't invent plans, no movie dialogue, no alcohol. No facts, dates or year names beyond what is given here.`,
    },
  ], stats);
  const clean = String(text || "").replace(/^\W*MODE\s*:[^\n]*(\n|$)/i, "").replace(/\*\*|__/g, "").trim();
  // AI down, out of quota or wrong script: a plain wish is better than none.
  if (!clean || !stats.model || /[\u0900-\u0D7F]/.test(clean)) return "Andariki, mee families ki happiness, health and full plates 😄 Enjoy the day, and call someone you love!";
  return clean.slice(0, 700);
}
export const wishHtml = (f, text) => `${f.emoji} <b>${escapeHtml(f.title)}</b>${f.isNew ? ` <b>${f.year}</b>` : ""} ${f.emoji}${f.years?.[f.year] ? `\n<i>${escapeHtml(f.years[f.year])}</i>` : ""}\n\n${escapeHtml(text)}`;

// Called by the 10-minute cron: sends each due wish once per group.
export async function wishFestivals(env, now = Date.now()) {
  if (!env.DB) return 0;
  const due = dueFestivals(now);
  if (!due.length) return 0;
  const { results: chats } = await env.DB.prepare("SELECT DISTINCT chat_id FROM (SELECT chat_id FROM messages UNION SELECT chat_id FROM members) WHERE chat_id < ?1").bind(0).all();
  let sentCount = 0;
  for (const f of due) {
    for (const { chat_id } of chats || []) {
      // Claim it first, so two overlapping runs can't both send. A failed try can be claimed again after 5 min.
      const claim = await env.DB
        .prepare(`INSERT INTO festival_wishes (chat_id, key, ts, sent) VALUES (?1, ?2, ?3, 0)
                  ON CONFLICT (chat_id, key) DO UPDATE SET ts = excluded.ts WHERE sent = 0 AND ts < ?4`)
        .bind(chat_id, f.key, now, now - 5 * 60 * 1000).run();
      if (!claim?.meta?.changes) continue;
      const stats = {};
      const text = await writeWish(env, f, stats);
      await recordCalls(env.DB, stats.calls, "festival");
      const sent = await tg(env, "sendMessage", { chat_id, text: wishHtml(f, text), parse_mode: "HTML" });
      const gone = !sent?.ok && (sent?.error_code === 403 || sent?.error_code === 400);
      if (sent?.ok || gone) await env.DB.prepare("UPDATE festival_wishes SET sent = ?3 WHERE chat_id = ?1 AND key = ?2").bind(chat_id, f.key, sent?.ok ? 1 : -1).run();
      if (sent?.ok) sentCount++;
      else console.error("festival wish failed", f.key, sent?.description);
    }
  }
  return sentCount;
}
