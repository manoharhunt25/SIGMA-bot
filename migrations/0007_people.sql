-- Who's who: everyone the bot has seen in a group, with their @username, so names, @usernames and
-- nicknames can be matched to one person. Nicknames stay in `members`. /forgetme deletes the row.
CREATE TABLE IF NOT EXISTS people (
  chat_id INTEGER NOT NULL,
  user_id INTEGER NOT NULL,
  display_name TEXT NOT NULL,
  username TEXT,
  is_bot INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (chat_id, user_id)
);
