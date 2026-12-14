-- One row per thing the bot did (reply, welcome, birthday run, command), for the health dashboard.
-- No message text is stored here. Only the last ~1000 rows are kept.
CREATE TABLE IF NOT EXISTS bot_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ts INTEGER NOT NULL,          -- when the bot finished (ms)
  kind TEXT NOT NULL,           -- reply | welcome | birthday_run | command
  chat_type TEXT,               -- private | group | supergroup
  ok INTEGER NOT NULL,          -- 1 = sent, 0 = failed, -1 = started but never finished (cut off)
  delivery_ms INTEGER,          -- Telegram message time -> webhook received
  total_ms INTEGER,             -- webhook received -> reply sent
  llm_ms INTEGER,               -- time spent waiting for the AI
  provider TEXT,
  model TEXT,
  failed_attempts TEXT,         -- JSON: models that failed/timed out before one answered
  note TEXT
);
CREATE INDEX IF NOT EXISTS idx_bot_events_ts ON bot_events (ts);
