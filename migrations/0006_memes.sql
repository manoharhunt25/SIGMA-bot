-- Memes added from Telegram (/meme) or the dashboard's bulk-add box. They work alongside the
-- built-in bank in src/meme-bank.js, with no deploy needed.
CREATE TABLE IF NOT EXISTS memes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  line TEXT NOT NULL,
  line_key TEXT NOT NULL UNIQUE,   -- lowercased, trimmed: stops duplicates
  source TEXT,
  lang TEXT NOT NULL DEFAULT 'any', -- te | hi | en | any
  moods TEXT NOT NULL,              -- space-separated moods (see MOOD_WORDS in src/memes.js)
  use_when TEXT,
  added_by INTEGER,                 -- Telegram user id, NULL when added from the dashboard
  added_by_name TEXT,
  chat_id INTEGER,
  ts INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_memes_added_by ON memes (added_by, ts);
