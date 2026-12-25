// Short-term chat memory in Cloudflare D1 (free tier).
// Keeps only the last KEEP messages per chat/topic; older ones are deleted on every save.

export const KEEP = 150; // stored per chat/topic (catch-up summaries and learning read these)
export const SHOW = 50; // sent to the AI as context

export const MEMORY = {
  async save(db, m) {
    if (!db) return; // memory not configured: bot still works, just without context
    try {
      await db.batch([
        db
          .prepare(
            `INSERT INTO messages (chat_id, thread_id, message_id, user_name, is_bot, reply_to_name, text, ts)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)`,
          )
          .bind(m.chatId, m.threadId, m.messageId, m.userName, m.isBot ? 1 : 0, m.replyToName, m.text.slice(0, 500), Date.now()),
        db
          .prepare(
            `DELETE FROM messages WHERE chat_id = ?1 AND thread_id IS ?2 AND id NOT IN (
               SELECT id FROM messages WHERE chat_id = ?1 AND thread_id IS ?2 ORDER BY id DESC LIMIT ?3)`,
          )
          .bind(m.chatId, m.threadId, KEEP),
      ]);
    } catch (e) {
      console.error("memory save failed", e);
    }
  },

  async recent(db, chatId, threadId, limit = SHOW) {
    if (!db) return [];
    try {
      const { results } = await db
        .prepare(
          `SELECT user_name, is_bot, reply_to_name, text FROM messages
           WHERE chat_id = ?1 AND thread_id IS ?2 ORDER BY id DESC LIMIT ?3`,
        )
        .bind(chatId, threadId, limit)
        .all();
      return (results || []).reverse(); // oldest first
    } catch (e) {
      console.error("memory read failed", e);
      return [];
    }
  },
};
