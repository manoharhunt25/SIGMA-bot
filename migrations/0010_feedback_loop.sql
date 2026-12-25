-- The bot's own replies, so the group's reactions can be matched to them (last 300 per chat).
CREATE TABLE IF NOT EXISTS bot_replies (
  chat_id INTEGER NOT NULL,
  message_id INTEGER NOT NULL,
  ts INTEGER NOT NULL,
  mode TEXT,
  asker_id INTEGER,
  asked TEXT,                   -- what it answered (empty for people who used /forgetme)
  reply TEXT NOT NULL,
  lesson_set INTEGER NOT NULL DEFAULT 0, -- which lessons it was written with
  PRIMARY KEY (chat_id, message_id)
);
-- One vote per person per reply and source (emoji reaction or text answer).
CREATE TABLE IF NOT EXISTS reply_votes (
  chat_id INTEGER NOT NULL,
  message_id INTEGER NOT NULL,
  user_id INTEGER NOT NULL,
  source TEXT NOT NULL,         -- emoji | text
  value INTEGER NOT NULL,
  PRIMARY KEY (chat_id, message_id, user_id, source)
);
-- Every version of the lessons. The newest is in use; parent = the version to go back to if it does worse.
CREATE TABLE IF NOT EXISTS lesson_sets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  chat_id INTEGER NOT NULL,
  lessons TEXT NOT NULL,        -- JSON list
  parent INTEGER,
  note TEXT,                    -- review | rollback | edited
  ts INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_lesson_sets_chat ON lesson_sets (chat_id, id);
