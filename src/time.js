// Time zone helpers (no libraries).
export const IST = "Asia/Kolkata";
export const CENTRAL = "America/Chicago";
export const SYDNEY = "Australia/Sydney";

// The wall-clock date and time in a zone. Formatters are slow to make, so each zone's is kept.
const formatters = new Map();
export function partsIn(tz, ms = Date.now()) {
  if (tz === IST) { // always UTC+5:30, no daylight saving: plain arithmetic
    const d = new Date(ms + 330 * 60e3);
    return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate(), hour: d.getUTCHours(), minute: d.getUTCMinutes(), second: d.getUTCSeconds() };
  }
  if (!formatters.has(tz)) formatters.set(tz, new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric" }));
  const p = Object.fromEntries(formatters.get(tz)
    .formatToParts(new Date(ms)).map((x) => [x.type, Number(x.value)]));
  return { year: p.year, month: p.month, day: p.day, hour: p.hour, minute: p.minute, second: p.second };
}

// Wall-clock time in a zone -> timestamp (daylight saving handled). Days past the month's end roll over.
export function zoned(tz, year, month, day, hour = 0, minute = 0) {
  const want = Date.UTC(year, month - 1, day, hour, minute);
  let t = want;
  for (let i = 0; i < 2; i++) {
    const p = partsIn(tz, t);
    t += want - Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  }
  return t;
}
