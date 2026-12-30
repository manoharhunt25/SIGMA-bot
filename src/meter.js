// Counts the bot's own Cloudflare usage and the messages it reads, for the dashboard. No Cloudflare API key needed:
// D1 reports rows read/written with every answer. Everything one run used is saved in a single write at its end.
// Counts this bot only; Cloudflare's limits are shared by everything in the account.
const DAY = 24 * 60 * 60 * 1000;

// Workers Free plan, per day (docs checked Dec 2026). Storage: per database.
export const CF_LIMITS = { requests: 100000, rowsRead: 5000000, rowsWritten: 100000, storage: 500 * 1000 * 1000 };
const FIELDS = ["requests", "crons", "rows_read", "rows_written", "messages", "imported", "replies"];
export const utcDay = (ts) => new Date(ts).toISOString().slice(0, 10);

let waiting = 0; // requests that never touched the database (e.g. blocked ones): saved with the next run that does

export function startMeter(env, ctx, kind) {
  if (!env.DB) return { env, ctx, end() {} };
  const m = { requests: 0, crons: 0, rows_read: 0, rows_written: 0, messages: 0, imported: 0, replies: 0, db_bytes: 0 };
  m[kind] = 1;
  const add = (r) => {
    const meta = r?.meta;
    if (meta) {
      m.rows_read += meta.rows_read || 0;
      m.rows_written += meta.rows_written || 0;
      if (meta.size_after) m.db_bytes = meta.size_after;
    }
    return r;
  };
  let used = false;
  const statement = (s) => ({
    real: s,
    bind: (...a) => statement(s.bind(...a)),
    run: async () => ((used = true), add(await s.run())),
    all: async () => ((used = true), add(await s.all())),
  });
  const db = env.DB;
  const DB = {
    prepare: (sql) => statement(db.prepare(sql)),
    batch: async (list) => {
      used = true;
      const out = await db.batch(list.map((s) => s.real));
      (out || []).forEach(add);
      return out;
    },
  };
  const jobs = [];
  return {
    env: { ...env, DB, METER: m },
    ctx: { waitUntil: (p) => (jobs.push(p), ctx.waitUntil(p)) },
    // Call when the handler is done: waits for its background work, then saves.
    end() {
      ctx.waitUntil((async () => {
        for (let i = 0; i < jobs.length; i++) await Promise.resolve(jobs[i]).catch(() => {});
        if (!used) {
          waiting += m.requests;
          return;
        }
        m.requests += waiting;
        waiting = 0;
        m.rows_read++; // this write itself
        m.rows_written++;
        try {
          await db.prepare(`INSERT INTO usage_daily (day, ${FIELDS.join(", ")}, db_bytes) VALUES (?1, ${FIELDS.map((_, i) => "?" + (i + 2)).join(", ")}, ?9)
            ON CONFLICT (day) DO UPDATE SET ${FIELDS.map((f) => `${f} = ${f} + excluded.${f}`).join(", ")},
              db_bytes = CASE WHEN excluded.db_bytes > 0 THEN excluded.db_bytes ELSE db_bytes END`)
            .bind(utcDay(Date.now()), ...FIELDS.map((f) => m[f]), m.db_bytes).run();
        } catch (e) {
          console.error("usage count failed", e);
        }
      })());
    },
  };
}

export const count = (env, what, n = 1) => {
  if (env.METER) env.METER[what] += n;
};

const level = (p) => (p >= 1 ? "critical" : p >= 0.9 ? "serious" : p >= 0.7 ? "warning" : "good");

export async function cloudflareReport(db, now = Date.now()) {
  const from = utcDay(now - 13 * DAY);
  const [recent, totals, first, old] = await Promise.all([
    db.prepare("SELECT * FROM usage_daily WHERE day >= ?1 AND day != 'before'").bind(from).all(),
    db.prepare("SELECT SUM(messages) AS messages, SUM(imported) AS imported, SUM(replies) AS replies, MAX(CASE WHEN day = ?1 THEN messages END) AS before FROM usage_daily").bind("before").all(),
    db.prepare("SELECT MIN(day) AS day FROM usage_daily WHERE day != ?1").bind("before").all(),
    db.prepare("SELECT key, value FROM settings WHERE key IN (?1, ?2)").bind("old_count", "deep_read").all(),
  ]);
  const setting = (k) => Number((old.results || []).find((r) => r.key === k)?.value) || 0;
  const rows = Object.fromEntries((recent.results || []).map((r) => [r.day, r]));
  const today = rows[utcDay(now)] || {};
  const latest = Object.values(rows).sort((a, b) => (a.day < b.day ? 1 : -1)).find((r) => r.db_bytes);
  const t = totals.results?.[0] || {};
  const meters = [
    ["requests", (today.requests || 0) + (today.crons || 0), CF_LIMITS.requests],
    ["rowsRead", today.rows_read || 0, CF_LIMITS.rowsRead],
    ["rowsWritten", today.rows_written || 0, CF_LIMITS.rowsWritten],
    ["storage", latest?.db_bytes || 0, CF_LIMITS.storage],
  ].map(([key, used, limit]) => ({ key, used, limit, pct: used / limit }));
  return {
    status: level(Math.max(...meters.map((m) => m.pct))),
    meters,
    crons: today.crons || 0,
    web: today.requests || 0,
    since: first.results?.[0]?.day || null,
    resetAt: Date.parse(utcDay(now + DAY)),
    messages: {
      // Everything it has read: live messages plus the old chat. The old-chat passes all read the same export,
      // so the widest one counts (adding them would count the same messages two or three times).
      total: (t.messages || 0) + Math.max(t.imported || 0, setting("old_count") || 0, setting("deep_read") || 0),
      today: today.messages || 0,
      live: t.messages || 0,
      before: t.before || 0, // part of live: estimated from before counting started
      imported: t.imported || 0,
      replies: t.replies || 0,
      searchable: setting("old_count"), // old messages the bot can look up
      deepRead: setting("deep_read"), // old messages read for its personality (tools/deep-read.mjs)
      daily: Array.from({ length: 14 }, (_, i) => utcDay(now - (13 - i) * DAY)).map((day) => ({ day, n: rows[day] ? rows[day].messages : null })),
    },
  };
}
