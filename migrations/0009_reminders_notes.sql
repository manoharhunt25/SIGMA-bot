-- Reminders set with /remind or "@bot remind me ...". sent: 0 = waiting, 1 = sent, -1 = dropped.
CREATE TABLE IF NOT EXISTS reminders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  chat_id INTEGER NOT NULL,
  thread_id INTEGER,
  user_id INTEGER NOT NULL,
  user_name TEXT NOT NULL,
  text TEXT NOT NULL,
  at INTEGER NOT NULL,
  sent INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_reminders_due ON reminders (sent, at);

-- What the bot has learned from the chat. Rewritten as it learns; /vibe shows it, /unlearn and /forgetme delete.
CREATE TABLE IF NOT EXISTS notes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  chat_id INTEGER NOT NULL,
  kind TEXT NOT NULL,           -- style | joke | person | self
  user_id INTEGER,              -- who it is about (kind = person)
  text TEXT NOT NULL,
  ts INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_notes_chat ON notes (chat_id);

ALTER TABLE people ADD COLUMN tz TEXT;                            -- /timezone
ALTER TABLE people ADD COLUMN no_learn INTEGER NOT NULL DEFAULT 0; -- 1 after /forgetme
