-- Searchable old chat: one row per short conversation, lines of "<user id>: text".
-- Filled by tools/import-memory.mjs from a Telegram export, after private lines are removed on your own computer.
CREATE VIRTUAL TABLE IF NOT EXISTS old_chat USING fts5(body, chat_id UNINDEXED, ts UNINDEXED, tokenize = 'unicode61');
