// Offline test: fakes Telegram, Groq and the D1 database, checks when the bot replies,
// what it remembers, and what context it sends to the AI.
import assert from "node:assert/strict";
import worker, { shouldReply, cleanText } from "../src/index.js";
import { KEEP } from "../src/memory.js";

// --- Tiny in-memory stand-in for Cloudflare D1 ---
function fakeDB() {
  const rows = [];
  let nextId = 1;
  const stmt = (sql) => ({
    bind: (...a) => ({
      async run() {
        if (sql.includes("INSERT")) {
          rows.push({ id: nextId++, chat_id: a[0], thread_id: a[1], message_id: a[2], user_name: a[3], is_bot: a[4], reply_to_name: a[5], text: a[6] });
        } else if (sql.includes("DELETE")) {
          const mine = rows.filter((r) => r.chat_id === a[0] && r.thread_id === a[1]).sort((x, y) => y.id - x.id);
          for (const r of mine.slice(a[2])) rows.splice(rows.indexOf(r), 1);
        }
      },
      async all() {
        const mine = rows.filter((r) => r.chat_id === a[0] && r.thread_id === a[1]).sort((x, y) => y.id - x.id).slice(0, a[2]);
        return { results: mine };
      },
    }),
  });
  return { rows, prepare: stmt, batch: async (list) => { for (const s of list) await s.run(); } };
}

const env = { BOT_USERNAME: "funny_bot", TELEGRAM_BOT_TOKEN: "TEST", GROQ_API_KEY: "TEST", WEBHOOK_SECRET: "s3cret", DB: fakeDB() };

let calls = [];
let geminiStatus = 200; // what the fake Gemini returns
globalThis.fetch = async (url, opts) => {
  calls.push({ url, body: JSON.parse(opts.body) });
  if (url.includes("generativelanguage")) {
    if (geminiStatus !== 200) return new Response('{"error":"quota"}', { status: geminiStatus });
    return new Response(JSON.stringify({ choices: [{ message: { content: "Gemini joke ra 😎" } }] }));
  }
  if (url.includes("groq")) {
    return new Response(JSON.stringify({ choices: [{ message: { content: "Arey bhai, nuvvu genius ra 😂" } }] }));
  }
  return new Response('{"ok":true,"result":{"message_id":999}}');
};

const group = { id: -100, type: "supergroup" };
let mid = 1;
const mk = (text, extra = {}) => ({ message_id: mid++, chat: group, from: { first_name: "Ravi" }, text, ...extra });
const mention = (text, extra = {}) => mk(text, { entities: [{ type: "mention", offset: text.indexOf("@"), length: 10 }], ...extra });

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
const prompt = () => calls.find((c) => c.url.includes("groq")).body.messages;

// 1. Ignores normal chatter, but remembers it.
await send(mk("Ivala biryani tinnanu", { from: { first_name: "Priya" } }));
await send(mk("Ekkada? Paradise aa?"));
assert.equal(calls.length, 0, "should not reply to normal chatter");
assert.equal(env.DB.rows.length, 2, "should remember group chatter");

// 2. Replies to a mention, with the earlier chat as context.
await send(mention("@funny_bot evaru better cheppu"));
assert.equal(calls.length, 3);
const user = prompt()[1].content;
assert.match(user, /RECENT GROUP CHAT/);
assert.match(user, /\[Priya\]: Ivala biryani tinnanu/);
assert.match(user, /\[Ravi\]: Ekkada\? Paradise aa\?/);
assert.match(user, /NOW REPLY TO Ravi:\nevaru better cheppu/);
assert.doesNotMatch(user, /evaru better cheppu[\s\S]*evaru better cheppu/, "current message not duplicated");
assert.match(prompt()[0].content, /romanized/);
assert.match(prompt()[0].content, /MEME BANK/);
const tg = calls.at(-1);
assert.match(tg.url, /sendMessage$/);
assert.equal(tg.body.chat_id, -100);

// 3. The bot's own reply is remembered too.
assert.ok(env.DB.rows.some((r) => r.is_bot === 1 && r.text.includes("genius")), "bot reply saved");

// 4. Replying to the bot works and includes the quoted bot message.
await send(mk("ha ha nice one", { reply_to_message: { text: "old joke", from: { username: "Funny_Bot" } } }));
assert.equal(calls.length, 3);
assert.match(prompt()[1].content, /replying to this message from YOU \(the bot\):\n"old joke"/);

// 5. Topics are kept separate.
await send(mention("@funny_bot topic lo unna", { is_topic_message: true, message_thread_id: 77 }));
assert.doesNotMatch(prompt()[1].content, /biryani/, "other topic's chat must not leak in");

// 6. Memory is trimmed to KEEP messages per chat.
for (let i = 0; i < KEEP + 10; i++) await send(mk(`spam ${i}`));
assert.equal(env.DB.rows.filter((r) => r.chat_id === -100 && r.thread_id === null).length, KEEP);

// 7. Ignores other bots and fake webhook calls; works without a database.
await send({ ...mention("@funny_bot hi"), from: { is_bot: true } });
assert.equal(calls.length, 0, "should ignore bots");
const res = await send(mention("@funny_bot hi"), "wrong");
assert.equal(res.status, 403);
const savedDB = env.DB; env.DB = undefined;
await send(mention("@funny_bot no memory"));
assert.equal(calls.length, 3, "still replies without memory");
env.DB = savedDB;

// 8. Gemini first, Groq as fallback.
env.GEMINI_API_KEY = "TEST";
await send(mention("@funny_bot gemini try"));
assert.match(calls[0].url, /sendChatAction$/, "shows typing first");
assert.ok(calls[1].url.includes("generativelanguage"), "tries Gemini first");
assert.equal(calls[1].body.model, "gemini-flash-latest");
assert.equal(calls.filter((c) => c.url.includes("groq")).length, 0, "no Groq call when Gemini answers");
assert.equal(calls.at(-1).body.text, "Gemini joke ra 😎");
geminiStatus = 429;
await send(mention("@funny_bot gemini quota over"));
assert.deepEqual(calls.filter((c) => c.url.includes("generativelanguage")).map((c) => c.body.model), ["gemini-flash-latest", "gemini-flash-lite-latest"], "tries both Gemini models");
assert.ok(calls.some((c) => c.url.includes("groq")), "falls back to Groq on 429");
assert.equal(calls.at(-1).body.text, "Arey bhai, nuvvu genius ra 😂");
geminiStatus = 200;
delete env.GEMINI_API_KEY;

// 9. Helpers.
assert.equal(shouldReply(mk("/joke@funny_bot", { entities: [{ type: "bot_command", offset: 0, length: 15 }] }), "funny_bot"), true);
assert.equal(shouldReply(mention("@other_bot hi"), "funny_bot"), false);
assert.equal(cleanText("@funny_bot", "funny_bot"), "(they just tagged you without saying anything)");
assert.equal(cleanText("/command1@funny_bot hello", "funny_bot"), "hello");

console.log("All tests passed ✅");
