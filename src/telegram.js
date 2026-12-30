// Small helper for Telegram Bot API calls.
export async function tg(env, method, body) {
  const res = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/${method}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  return res.json().catch(() => ({ ok: false }));
}

export function escapeHtml(s) {
  return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

// The commands shown in the bot's "/" menu.
export const COMMANDS = [
  { command: "remind", description: "Set a reminder: /remind 8pm call home" },
  { command: "reminders", description: "Waiting reminders (cancel: /unremind 1)" },
  { command: "catchup", description: "What did I miss?" },
  { command: "poll", description: "Make a poll: /poll Dinner? Biryani, Pizza" },
  { command: "learn", description: "Teach me: /learn <fact>, or reply to a message with /learn" },
  { command: "vibe", description: "What I've learned about this group" },
  { command: "nick", description: "Set your nickname: /nick Bunny" },
  { command: "birthday", description: "Set your birthday: /birthday 25-12" },
  { command: "birthdays", description: "Show upcoming birthdays" },
  { command: "festivals", description: "Show the next festivals and holidays" },
  { command: "meme", description: "Teach me a meme: /meme Thaggedhe Le - when to use it" },
  { command: "memes", description: "Meme bank size and latest additions" },
  { command: "unmeme", description: "Remove a meme you added: /unmeme <line>" },
  { command: "forgetme", description: "Delete everything saved about you" },
  { command: "timezone", description: "Your time zone for reminders: /timezone IST or AEDT" },
  { command: "unlearn", description: "Delete a wrong note: /unlearn <words>" },
  { command: "chime", description: "Join busy chats on my own: /chime on or /chime off" },
];
