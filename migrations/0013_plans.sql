-- Plans people mention for themselves ("interview on Friday"), so the bot can ask how it went a day or two later.
-- Found by the regular learning run (no extra AI call). /forgetme deletes a person's plans.
CREATE TABLE IF NOT EXISTS plans (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  chat_id INTEGER NOT NULL,
  user_id INTEGER NOT NULL,
  what TEXT NOT NULL,
  due TEXT NOT NULL, -- YYYY-MM-DD, India date
  asked INTEGER NOT NULL DEFAULT 0,
  ts INTEGER NOT NULL,
  UNIQUE (chat_id, user_id, due)
);
CREATE INDEX IF NOT EXISTS idx_plans_due ON plans (chat_id, asked, due);
