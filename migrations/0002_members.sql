-- Nicknames and birthdays, set by members themselves (/nick, /birthday) or by a group admin.
-- Birthday is day + month only (no year). /forgetme deletes the row.
CREATE TABLE IF NOT EXISTS members (
  chat_id INTEGER NOT NULL,
  user_id INTEGER NOT NULL,
  display_name TEXT NOT NULL,
  nickname TEXT,
  bday_day INTEGER,
  bday_month INTEGER,
  last_wished_year INTEGER,
  PRIMARY KEY (chat_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_members_bday ON members (bday_month, bday_day);
