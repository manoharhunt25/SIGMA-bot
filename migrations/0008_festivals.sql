-- One row per festival wish per group, so a wish is sent once. sent: 0 = in progress or failed (retried),
-- 1 = sent, -1 = the group can't be reached.
CREATE TABLE IF NOT EXISTS festival_wishes (
  chat_id INTEGER NOT NULL,
  key TEXT NOT NULL,            -- e.g. ugadi-2027
  ts INTEGER NOT NULL,
  sent INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (chat_id, key)
);
