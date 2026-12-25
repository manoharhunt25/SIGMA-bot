// Time zone helpers (no libraries).
export const IST = "Asia/Kolkata";
export const CENTRAL = "America/Chicago";

// The wall-clock date and time in a zone.
export function partsIn(tz, ms = Date.now()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric" })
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
