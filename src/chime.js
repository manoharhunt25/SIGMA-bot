// Joins in on its own: when the group is busy (more than BUSY human messages in WINDOW), the bot drops one
// comment on the conversation without being tagged. At most one per GAP per chat/topic, and never while it is
// already part of the conversation. Members can turn it off with /chime off.

export const BUSY = 15; // more than this many messages...
export const WINDOW = 10 * 60 * 1000; // ...in 10 minutes
export const GAP = 10 * 60 * 1000; // then quiet for at least 10 minutes
const RECENT_BOT = 6; // the bot spoke in the last 6 messages: it's already in the chat, so no chime-in

const offKey = (chatId) => `chime_off:${chatId}`;
const lastKey = (chatId, threadId) => `chime:${chatId}:${threadId ?? 0}`;

export const CHIME = {
  async isOff(db, chatId) {
    return (await db.prepare("SELECT value FROM settings WHERE key = ?1").bind(offKey(chatId)).all()).results?.[0]?.value === "1";
  },
  async set(db, chatId, on) {
    await db.prepare("INSERT INTO settings (key, value) VALUES (?1, ?2) ON CONFLICT (key) DO UPDATE SET value = excluded.value").bind(offKey(chatId), on ? "0" : "1").run();
  },

  // Should the bot chime in now? Cheap checks first; the claim makes sure only one message triggers it.
  async due(db, chatId, threadId, now = Date.now()) {
    if (!db) return 0;
    try {
      const { results } = await db.prepare(
        "SELECT is_bot, ts FROM messages WHERE chat_id = ?1 AND thread_id IS ?2 ORDER BY id DESC LIMIT ?3",
      ).bind(chatId, threadId, BUSY + 10).all();
      const rows = results || [];
      if (rows.slice(0, RECENT_BOT).some((r) => r.is_bot)) return 0;
      const busy = rows.filter((r) => !r.is_bot && r.ts > now - WINDOW).length;
      if (busy <= BUSY) return 0;
      if (await CHIME.isOff(db, chatId)) return 0;
      const claim = await db.prepare(
        "INSERT INTO settings (key, value) VALUES (?1, ?2) ON CONFLICT (key) DO UPDATE SET value = excluded.value WHERE CAST(settings.value AS INTEGER) < ?3",
      ).bind(lastKey(chatId, threadId), String(now), now - GAP).run();
      return claim?.meta?.changes ? busy : 0;
    } catch (e) {
      console.error("chime check failed", e);
      return 0;
    }
  },
};

// Replaces "NOW REPLY TO ..." in the prompt: nobody asked, so it comments on the conversation itself.
export const chimeTask = (busy) => `NOBODY TAGGED YOU. The group is in a lively conversation right now (${busy} messages in the last 10 minutes).
Jump in on your own, like the friend who was reading along and can't stay quiet:
- ONE short message (1-2 sentences) about what they are talking about RIGHT NOW: the latest few messages, their mood and vibe.
- Add something: a callback, a twist, a hype line, a fitting reference. Don't summarise the chat, don't ask "what's going on guys".
- Don't answer a question meant for someone else, and don't speak for anyone.
- Match the mood: hyped chat gets hype, a debate gets a witty take on both sides, a roast session gets a fair jab at the right person.
- If they are serious, sad, arguing for real, or talking about something private: either one short warm line, or write exactly SKIP.`;

// The AI says SKIP when chiming in doesn't fit.
export const isSkip = (text) => /^\W*skip\W*$/i.test(String(text || "").trim());
