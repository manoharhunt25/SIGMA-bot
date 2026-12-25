-- One row per UTC day (Cloudflare's free limits reset at 00:00 UTC): what the bot used and how much it read.
-- Counters only, no message text. The row 'before' holds the totals from before counting started.
CREATE TABLE IF NOT EXISTS usage_daily (
  day TEXT PRIMARY KEY,                  -- 2026-12-25 | before
  requests INTEGER NOT NULL DEFAULT 0,   -- web requests (Telegram updates, dashboard)
  crons INTEGER NOT NULL DEFAULT 0,      -- scheduled runs
  rows_read INTEGER NOT NULL DEFAULT 0,
  rows_written INTEGER NOT NULL DEFAULT 0,
  db_bytes INTEGER NOT NULL DEFAULT 0,   -- latest database size
  messages INTEGER NOT NULL DEFAULT 0,   -- text messages from people in groups
  imported INTEGER NOT NULL DEFAULT 0,   -- old messages read by the chat importer
  replies INTEGER NOT NULL DEFAULT 0     -- AI replies the bot sent in groups
) WITHOUT ROWID;

-- Starting point: every message ever saved (ids are never reused) minus the bot's own replies, plus commands.
INSERT OR IGNORE INTO usage_daily (day, messages, replies)
SELECT 'before', MAX(0, saved - replies) + commands, replies FROM (
  SELECT COALESCE((SELECT seq FROM sqlite_sequence WHERE name = 'messages'), 0) AS saved,
         (SELECT COUNT(*) FROM bot_events WHERE kind = 'reply' AND ok = 1 AND chat_type != 'private') AS replies,
         (SELECT COUNT(*) FROM bot_events WHERE kind = 'command' AND chat_type != 'private') AS commands);
