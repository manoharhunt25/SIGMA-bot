-- Recent group messages, so the bot understands what the chat is about.
-- Only the last ~40 messages per chat/topic are kept; older ones are deleted automatically.
CREATE TABLE IF NOT EXISTS messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  chat_id INTEGER NOT NULL,
  thread_id INTEGER,
  message_id INTEGER NOT NULL,
  user_name TEXT NOT NULL,
  is_bot INTEGER NOT NULL DEFAULT 0,
  reply_to_name TEXT,
  text TEXT NOT NULL,
  ts INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_messages_chat ON messages (chat_id, thread_id, id);
