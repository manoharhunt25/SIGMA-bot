// What the bot did and how long it took, for the health dashboard (Cloudflare D1, table bot_events).
// A row is written when work starts (ok = -1) and updated when it ends (1 = sent, 0 = failed).
// A row left at -1 means Cloudflare cut the work off before it finished.
// No message text is stored. Only the newest KEEP rows are kept.

export const KEEP = 1000;

export const EVENTS = {
  async start(db, kind, fields = {}) {
    if (!db) return null;
    try {
      const r = await db
        .prepare(`INSERT INTO bot_events (ts, kind, chat_type, ok, delivery_ms) VALUES (?1, ?2, ?3, -1, ?4) RETURNING id`)
        .bind(Date.now(), kind, fields.chatType ?? null, fields.deliveryMs ?? null)
        .all();
      const id = r.results?.[0]?.id ?? null;
      if (id && id % 50 === 0) {
        await db.prepare(`DELETE FROM bot_events WHERE id <= ?1`).bind(id - KEEP).run();
      }
      return id;
    } catch (e) {
      console.error("events start failed", e);
      return null;
    }
  },

  async finish(db, id, f) {
    if (!db || !id) return;
    try {
      await db
        .prepare(
          `UPDATE bot_events SET ts = ?2, ok = ?3, total_ms = ?4, llm_ms = ?5, provider = ?6, model = ?7,
           failed_attempts = ?8, note = ?9 WHERE id = ?1`,
        )
        .bind(
          id,
          Date.now(),
          f.ok ? 1 : 0,
          f.totalMs ?? null,
          f.llmMs ?? null,
          f.provider ?? null,
          f.model ?? null,
          f.attempts?.length ? JSON.stringify(f.attempts) : null,
          f.note ?? null,
        )
        .run();
    } catch (e) {
      console.error("events finish failed", e);
    }
  },

  async since(db, ms) {
    const { results } = await db.prepare(`SELECT * FROM bot_events WHERE ts >= ?1 ORDER BY id DESC`).bind(ms).all();
    return results || [];
  },
};
