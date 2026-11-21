// Offline test: fakes Telegram and Groq, checks when the bot replies and what it sends.
import assert from "node:assert/strict";
import worker, { shouldReply, cleanText } from "../src/index.js";

const env = {
  BOT_USERNAME: "funny_bot",
  TELEGRAM_BOT_TOKEN: "TEST",
  GROQ_API_KEY: "TEST",
  WEBHOOK_SECRET: "s3cret",
};

let calls = [];
globalThis.fetch = async (url, opts) => {
  calls.push({ url, body: JSON.parse(opts.body) });
  if (url.includes("groq")) {
    return new Response(JSON.stringify({ choices: [{ message: { content: "Arey bhai, nuvvu genius ra 😂" } }] }));
  }
  return new Response('{"ok":true}');
};

const group = { id: -100, type: "supergroup" };
const mk = (text, extra = {}) => ({ message_id: 7, chat: group, from: { first_name: "Ravi" }, text, ...extra });
const mention = (text) => mk(text, { entities: [{ type: "mention", offset: text.indexOf("@"), length: 10 }] });

async function send(message, secret = "s3cret") {
  calls = [];
  const pending = [];
  const res = await worker.fetch(
    new Request("https://w.example/webhook", {
      method: "POST",
      headers: { "X-Telegram-Bot-Api-Secret-Token": secret },
      body: JSON.stringify({ message }),
    }),
    env,
    { waitUntil: (p) => pending.push(p) },
  );
  await Promise.all(pending);
  return res;
}

// Ignores normal group chatter.
await send(mk("hello everyone"));
assert.equal(calls.length, 0, "should ignore messages without a mention");

// Replies to an @mention, quoting the message, and strips the mention.
await send(mention("@funny_bot em chestunnav?"));
assert.equal(calls.length, 2);
const groqBody = calls[0].body;
assert.equal(groqBody.messages.at(-1).content, "[Ravi]: em chestunnav?");
assert.match(groqBody.messages[0].content, /romanized/);
const tg = calls[1];
assert.match(tg.url, /sendMessage$/);
assert.equal(tg.body.chat_id, -100);
assert.equal(tg.body.reply_parameters.message_id, 7);
assert.equal(tg.body.text, "Arey bhai, nuvvu genius ra 😂");

// Replies when someone replies to the bot's own message, with that message as context.
await send(mk("ha ha nice one", { reply_to_message: { text: "old joke", from: { username: "Funny_Bot" } } }));
assert.equal(calls.length, 2);
assert.deepEqual(calls[0].body.messages[1], { role: "assistant", content: "old joke" });

// Ignores other bots and fake webhook calls.
await send({ ...mention("@funny_bot hi"), from: { is_bot: true } });
assert.equal(calls.length, 0, "should ignore bots");
const res = await send(mention("@funny_bot hi"), "wrong");
assert.equal(res.status, 403);
assert.equal(calls.length, 0, "should reject requests without the secret");

// Helpers.
assert.equal(shouldReply(mk("/joke@funny_bot", { entities: [{ type: "bot_command", offset: 0, length: 15 }] }), "funny_bot"), true);
assert.equal(shouldReply(mention("@other_bot hi"), "funny_bot"), false);
assert.equal(cleanText("@funny_bot", "funny_bot"), "(they just tagged you without saying anything)");

console.log("All tests passed ✅");
