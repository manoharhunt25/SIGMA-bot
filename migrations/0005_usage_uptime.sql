-- One row per AI call (replies, failovers and live probes), so the dashboard can show quota use per model.
-- Token counts come from the provider's response. No message text is stored. Kept ~3 days.
CREATE TABLE IF NOT EXISTS ai_calls (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ts INTEGER NOT NULL,          -- when the call finished (ms)
  provider TEXT NOT NULL,       -- gemini | groq
  model TEXT NOT NULL,
  ok INTEGER NOT NULL,          -- 1 = answered, 0 = failed
  status INTEGER,               -- HTTP status (0 = no answer, e.g. timeout)
  ms INTEGER,
  tokens_in INTEGER,
  tokens_out INTEGER,
  source TEXT                   -- reply | probe
);
CREATE INDEX IF NOT EXISTS idx_ai_calls_ts ON ai_calls (ts);

-- One row per scheduled health check (every 10 min), so outages stay visible after they end.
-- Kept ~8 days.
CREATE TABLE IF NOT EXISTS health_checks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ts INTEGER NOT NULL,
  status TEXT NOT NULL,         -- good | warning | serious | critical
  problems TEXT,                -- JSON [{level, text}]
  alerted INTEGER NOT NULL DEFAULT 0  -- 1 = a Telegram alert was sent at this check
);
CREATE INDEX IF NOT EXISTS idx_health_checks_ts ON health_checks (ts);
