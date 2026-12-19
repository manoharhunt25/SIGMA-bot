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
  { command: "nick", description: "Set your nickname: /nick Bunny" },
  { command: "birthday", description: "Set your birthday: /birthday 25-12" },
  { command: "birthdays", description: "Show upcoming birthdays" },
  { command: "meme", description: "Teach me a meme: /meme Thaggedhe Le - when to use it" },
  { command: "memes", description: "Meme bank size and latest additions" },
  { command: "unmeme", description: "Remove a meme you added: /unmeme <line>" },
  { command: "forgetme", description: "Delete your saved nickname and birthday" },
];
