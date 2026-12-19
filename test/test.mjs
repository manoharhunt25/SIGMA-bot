// Offline test: fakes Telegram and the AI, uses real SQLite in place of D1, checks when the bot replies,
// what it remembers, and what context it sends to the AI.
import assert from "node:assert/strict";
import worker, { shouldReply, cleanText } from "../src/index.js";
import { KEEP } from "../src/memory.js";
import { parseBirthday, istToday, upcoming } from "../src/members.js";
import { wishBirthdays } from "../src/greetings.js";

// --- Real SQLite (node:sqlite) wrapped to look like Cloudflare D1, with the real migrations ---
import { DatabaseSync } from "node:sqlite";
import { readdirSync, readFileSync } from "node:fs";
function testDB() {
  const db = new DatabaseSync(":memory:");
  const dir = new URL("../migrations/", import.meta.url);
  for (const f of readdirSync(dir).sort()) db.exec(readFileSync(new URL(f, dir), "utf8"));
  const prepare = (sql) => ({
    bind: (...a) => ({
      async run() { const r = db.prepare(sql).run(...a); return { meta: { changes: r.changes } }; },
      async all() { return { results: db.prepare(sql).all(...a) }; },
    }),
  });
  return {
    prepare,
    batch: async (list) => { for (const st of list) await st.run(); },
    get rows() { return db.prepare("SELECT * FROM messages").all(); },
    members() { return db.prepare("SELECT * FROM members").all(); },
    events() { return db.prepare("SELECT * FROM bot_events ORDER BY id DESC").all(); },
    q(sql) { return db.prepare(sql).all(); },
    raw(sql) { db.exec(sql); },
  };
}

const env = { BOT_USERNAME: "funny_bot", TELEGRAM_BOT_TOKEN: "TEST", GROQ_API_KEY: "TEST", WEBHOOK_SECRET: "s3cret", DB: testDB() };

let calls = [];
let geminiStatus = 200; // what the fake Gemini returns
globalThis.fetch = async (url, opts) => {
  calls.push({ url, body: opts?.body ? JSON.parse(opts.body) : null });
  if (url.includes("generativelanguage")) {
    // "hang" = never answers (like Gemini Flash's free tier taking 60-110 s); only the timeout ends it.
    if (geminiStatus === "hang") {
      const keepAlive = setTimeout(() => {}, 5000); // Node doesn't wait on AbortSignal.timeout alone
      return new Promise((_, reject) => opts.signal.addEventListener("abort", () => (clearTimeout(keepAlive), reject(opts.signal.reason))));
    }
    if (geminiStatus === 429) return new Response('[{"error":{"code":429,"details":[{"violations":[{"quotaId":"GenerateRequestsPerDayPerProjectPerModel-FreeTier","quotaValue":"20"}]}]}}]', { status: 429 });
    if (geminiStatus !== 200) return new Response('{"error":"quota"}', { status: geminiStatus });
    return new Response(JSON.stringify({ choices: [{ message: { content: globalThis.AI_TEXT || "Gemini joke ra 😎" } }], usage: { prompt_tokens: 900, completion_tokens: 40 } }));
  }
  if (url.includes("groq")) {
    return new Response(JSON.stringify({ choices: [{ message: { content: globalThis.AI_TEXT || "Arey bhai, nuvvu genius ra 😂" } }], usage: { prompt_tokens: 1000, completion_tokens: 60 } }), {
      headers: { "x-ratelimit-limit-requests": "1000", "x-ratelimit-remaining-requests": "990", "x-ratelimit-reset-requests": "2m59.5s", "x-ratelimit-limit-tokens": "8000", "x-ratelimit-remaining-tokens": "6940", "x-ratelimit-reset-tokens": "7.9s" },
    });
  }
  if (url.endsWith("getMe")) return new Response('{"ok":true,"result":{"username":"funny_bot","first_name":"Funny","can_read_all_group_messages":true}}');
  if (url.endsWith("getWebhookInfo")) return new Response('{"ok":true,"result":{"url":"https://w.example/webhook","pending_update_count":0}}');
  if (url.endsWith("getChatMember")) {
    return new Response(JSON.stringify({ ok: true, result: { status: JSON.parse(opts.body).user_id === 42 ? "administrator" : "member" } }));
  }
  return new Response('{"ok":true,"result":{"message_id":999}}');
};

const group = { id: -100, type: "supergroup" };
let mid = 1;
const mk = (text, extra = {}) => ({ message_id: mid++, chat: group, from: { id: 1, first_name: "Ravi" }, text, ...extra });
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
await send(mk("Ivala biryani tinnanu", { from: { id: 2, first_name: "Priya" } }));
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
assert.match(user, /MEMES THAT FIT THIS MOMENT \(mood: food/, "biryani chat picks food-mood memes");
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

// 8. Default order is Groq first; with AI_ORDER flipped, Gemini first and Groq as fallback.
env.GEMINI_API_KEY = "TEST";
await send(mention("@funny_bot speed test"));
assert.ok(calls[1].url.includes("groq"), "tries Groq first by default");
assert.equal(calls.filter((c) => c.url.includes("generativelanguage")).length, 0, "no Gemini call when Groq answers");
calls.length = 0;
env.AI_ORDER = "gemini,groq";
await send(mention("@funny_bot gemini try"));
assert.match(calls[0].url, /sendChatAction$/, "shows typing first");
assert.ok(calls[1].url.includes("generativelanguage"), "tries Gemini first");
assert.equal(calls[1].body.model, "gemini-flash-lite-latest", "fast Flash-Lite is the default");
env.GEMINI_MODEL = "gemini-flash-latest,gemini-flash-lite-latest";
assert.equal(calls.filter((c) => c.url.includes("groq")).length, 0, "no Groq call when Gemini answers");
assert.equal(calls.at(-1).body.text, "Gemini joke ra 😎");
geminiStatus = 429;
await send(mention("@funny_bot gemini quota over"));
assert.deepEqual(calls.filter((c) => c.url.includes("generativelanguage")).map((c) => c.body.model), ["gemini-flash-latest", "gemini-flash-lite-latest"], "tries both Gemini models");
assert.ok(calls.some((c) => c.url.includes("groq")), "falls back to Groq on 429");
assert.equal(calls.at(-1).body.text, "Arey bhai, nuvvu genius ra 😂");

// A Gemini call that hangs is cut off by the timeout and Groq answers instead.
geminiStatus = "hang";
env.LLM_TIMEOUT_MS = "50";
const t0 = Date.now();
await send(mention("@funny_bot gemini stuck"));
assert.ok(Date.now() - t0 < 2000, "doesn't wait for a hanging model");
assert.equal(calls.at(-1).body.text, "Arey bhai, nuvvu genius ra 😂", "Groq answers after Gemini times out");
const ev = env.DB.events()[0];
assert.equal(ev.ok, 1);
assert.equal(ev.provider, "groq");
assert.match(ev.failed_attempts, /timeout/, "records which model timed out");
delete env.LLM_TIMEOUT_MS;
delete env.GEMINI_MODEL;
geminiStatus = 200;
delete env.GEMINI_API_KEY;
delete env.AI_ORDER;

// 9. Helpers.
assert.equal(shouldReply(mk("/joke@funny_bot", { entities: [{ type: "bot_command", offset: 0, length: 15 }] }), "funny_bot"), true);
assert.equal(shouldReply(mention("@other_bot hi"), "funny_bot"), false);
assert.equal(cleanText("@funny_bot", "funny_bot"), "(they just tagged you without saying anything)");
assert.equal(cleanText("/command1@funny_bot hello", "funny_bot"), "hello");

// 10. Commands: nick, birthday, birthdays, forgetme.
const cmd = (text, extra = {}) => mk(text, { entities: [{ type: "bot_command", offset: 0, length: text.split(" ")[0].length }], ...extra });
const lastText = () => calls.filter((c) => c.url.endsWith("sendMessage")).at(-1)?.body.text;

await send(cmd("/nick Bunny"));
assert.match(lastText(), /Bunny/);
assert.equal(calls.filter((c) => c.url.includes("groq")).length, 0, "commands don't call the AI");
assert.equal(env.DB.members().find((m) => m.user_id === 1).nickname, "Bunny");

await send(cmd("/birthday 25-12"));
assert.match(lastText(), /25 Dec/);
await send(cmd("/birthday 31-02"));
assert.match(lastText(), /Format/, "rejects impossible dates");
await send(cmd("/nick"));
assert.match(lastText(), /Usage/);
await send(cmd("/nick@other_bot Bunny2"));
assert.equal(calls.length, 0, "ignores commands meant for another bot");

// Non-admin can't set someone else's nickname; admin (id 42) can.
const priyaMsg = { message_id: 5, from: { id: 2, first_name: "Priya" }, text: "hi" };
await send(cmd("/nick Chinni", { reply_to_message: priyaMsg }));
assert.match(lastText(), /Only group admins/);
await send(cmd("/nick Chinni", { from: { id: 42, first_name: "Admin" }, reply_to_message: priyaMsg }));
assert.match(lastText(), /Priya is now "Chinni"/);
await send(cmd("/birthday 1-1", { from: { id: 42, first_name: "Admin" }, reply_to_message: priyaMsg }));
assert.equal(env.DB.members().find((m) => m.user_id === 2).bday_month, 1);

await send(cmd("/birthdays"));
assert.match(lastText(), /Upcoming birthdays/);
assert.match(lastText(), /25 Dec - Bunny/);

// 11. Nicknames reach the AI prompt.
await send(mention("@funny_bot nenu evaru?"));
const p = prompt()[1].content;
assert.match(p, /Ravi = "Bunny"/);
assert.match(p, /Priya = "Chinni"/);
assert.match(p, /NOW REPLY TO Ravi \(nickname: Bunny\)/);

// 12. Welcome new members (not bots).
await send({ message_id: mid++, chat: group, from: { id: 7, first_name: "Teja" }, new_chat_members: [{ id: 7, first_name: "Teja" }, { id: 8, is_bot: true, first_name: "Spam" }] });
assert.ok(calls.some((c) => c.url.includes("groq")), "welcome is written by the AI");
assert.equal(lastText(), "Arey bhai, nuvvu genius ra 😂");
assert.match(prompt()[1].content, /joined the group: Teja\./);

// 13. Birthday cron: wishes once per year, at 00:00 IST on the right day.
calls = [];
const xmasIST = new Date("2026-12-24T18:30:00Z"); // = 25 Dec 00:00 IST
assert.deepEqual([istToday(xmasIST).day, istToday(xmasIST).month], [25, 12]);
assert.equal(await wishBirthdays(env, xmasIST), 1);
const wish = calls.filter((c) => c.url.endsWith("sendMessage")).at(-1).body;
assert.equal(wish.parse_mode, "HTML");
assert.match(wish.text, /^🎂 <a href="tg:\/\/user\?id=1">Bunny<\/a> /);
assert.equal(await wishBirthdays(env, xmasIST), 0, "no double wish the same year");
assert.equal(await wishBirthdays(env, new Date("2027-12-24T18:30:00Z")), 1, "wishes again next year");

// /forgetme removes everything.
await send(cmd("/forgetme"));
assert.match(lastText(), /Deleted/);
assert.equal(env.DB.members().some((m) => m.user_id === 1), false);

// 14. Date helpers.
assert.deepEqual(parseBirthday("5/3"), { day: 5, month: 3 });
assert.equal(parseBirthday("29-02")?.day, 29);
assert.equal(parseBirthday("hello"), null);
const feb28 = istToday(new Date("2027-02-27T18:30:00Z")); // 28 Feb 2027, not a leap year
assert.equal(feb28.dates.length, 2, "29 Feb birthdays wished on 28 Feb in non-leap years");
assert.deepEqual(upcoming([{ bday_day: 1, bday_month: 1 }, { bday_day: 26, bday_month: 12 }], { day: 25, month: 12 }).map((m) => m.bday_month), [12, 1]);

// 15. Every reply/command/welcome is recorded for the dashboard (no message text stored).
const evs = env.DB.events();
assert.ok(evs.length > 10);
assert.ok(evs.every((e) => e.ok !== -1), "nothing left unfinished");
assert.ok(evs.some((e) => e.kind === "reply" && e.total_ms != null && e.model));
assert.ok(evs.some((e) => e.kind === "command" && e.note === "/nick"));
assert.ok(evs.some((e) => e.kind === "welcome"));
assert.ok(!JSON.stringify(evs).includes("biryani"), "no chat text in events");

// 16. Health API needs the key; dashboard page loads.
const get = (path, auth) => worker.fetch(new Request("https://w.example" + path, { headers: auth ? { authorization: "Bearer " + auth } : {} }), env, { waitUntil() {} });
assert.equal((await get("/api/health")).status, 403);
assert.equal((await get("/api/health", "wrong")).status, 403);
const health = await (await get("/api/health", "s3cret")).json();
assert.equal(health.bots[0].username, "funny_bot");
assert.equal(health.db.ok, true);
assert.ok(health.summary.sent > 0);
assert.ok(!JSON.stringify(health).includes("TEST"), "no tokens or keys in the report");
env.DASHBOARD_KEY = "dash";
assert.equal((await get("/api/health", "s3cret")).status, 403, "dashboard key replaces webhook secret when set");
assert.equal((await get("/api/health", "dash")).status, 200);
const page = await get("/dashboard");
assert.match(await page.text(), /<title>HUNT's BOTS · Health<\/title>/);
assert.equal(health.daily.length, 7, "7-day trend");
assert.equal(health.heat.length, 7);
assert.equal(health.heat[0].length, 24);
assert.ok(health.heat.flat().reduce((a, b) => a + b, 0) > 0, "heatmap counts interactions");
assert.equal(typeof health.community.members, "number");
assert.ok(Array.isArray(health.community.people) && health.community.people.every((p) => "name" in p && "nickname" in p && "birthday" in p), "member list for the dashboard");
assert.equal(new Set(health.community.people.map((p) => p.name)).size, health.community.people.length, "one row per person");
assert.equal(health.alerts.enabled, false);

// 17. Telegram alerts: DM only when the level changes, then a recovery DM.
const tick = async () => { const p = []; await worker.scheduled({ cron: "*/10 * * * *" }, env, { waitUntil: (x) => p.push(x) }); await Promise.all(p); };
const dms = () => calls.filter((c) => c.url.endsWith("sendMessage") && c.body.chat_id === "777");
calls = [];
await tick();
assert.equal(dms().length, 0, "alerts off without ALERT_CHAT_ID");
env.ALERT_CHAT_ID = "777";
await tick();
assert.equal(dms().length, 0, "no alert while healthy");
geminiStatus = 500; env.GEMINI_API_KEY = "TEST"; const savedGroq = env.GROQ_API_KEY; delete env.GROQ_API_KEY;
await send(mention("@funny_bot everything down"));
assert.equal(env.DB.events()[0].ok, 0, "failure recorded");
calls = [];
await tick();
assert.equal(dms().length, 1, "alert sent when a reply fails");
assert.match(dms()[0].body.text, /HUNT's BOTS — Needs attention/);
assert.match(dms()[0].body.text, /1 reply failed/);
calls = [];
await tick();
assert.equal(dms().length, 0, "no repeat alert for the same problem");
env.GROQ_API_KEY = savedGroq; geminiStatus = 200; delete env.GEMINI_API_KEY;
env.DB.raw("UPDATE bot_events SET ts = ts - 3600000 WHERE ok = 0");
calls = [];
await tick();
assert.equal(dms().length, 1, "recovery message once healthy again");
assert.match(dms()[0].body.text, /All systems operational/);
const post = await worker.fetch(new Request("https://w.example/api/alert-test", { method: "POST", headers: { authorization: "Bearer dash" } }), env, { waitUntil() {} });
assert.equal((await post.json()).ok, true, "test alert endpoint");
assert.match(dms().at(-1).body.text, /test alert/);

// 18. AI quota tracking: every call logged with tokens; Groq's live headers and Gemini's 429 limit are kept.
const aiRows = env.DB.q("SELECT * FROM ai_calls");
assert.ok(aiRows.some((r) => r.provider === "groq" && r.tokens_in === 1000 && r.tokens_out === 60 && r.ok === 1), "groq call + tokens logged");
assert.ok(aiRows.some((r) => r.provider === "gemini" && r.status === 429), "429 logged");
assert.ok(aiRows.some((r) => r.provider === "gemini" && r.status === 0), "timeout logged");
const u = await (await get("/api/usage", "dash")).json();
env.GEMINI_API_KEY = "TEST";
const u2 = await (await get("/api/usage", "dash")).json();
delete env.GEMINI_API_KEY;
const groqU = u.models.find((m) => m.provider === "groq");
assert.equal(groqU.meters.find((m) => m.key === "rpd").source, "live", "Groq daily limit from headers");
assert.equal(groqU.meters.find((m) => m.key === "rpd").limit, 1000);
assert.equal(groqU.live.remainingTokens, 6940);
assert.ok(groqU.meters.find((m) => m.key === "tpd").used > 0, "tokens counted");
const gemU = u2.models.find((m) => m.provider === "gemini");
assert.equal(gemU.meters.find((m) => m.key === "rpd").limit, 20, "Gemini daily limit learned from the 429 body");
assert.equal(gemU.meters.find((m) => m.key === "rpd").source, "from 429");
assert.ok(gemU.resetAt > Date.now(), "Gemini reset time (midnight PT)");
assert.equal((await get("/api/usage")).status, 403, "usage API needs the key");
assert.ok(!JSON.stringify(u).includes("TEST"));

// 19. Every scheduled check is saved, so outages stay on the dashboard after they clear.
const checks = env.DB.q("SELECT * FROM health_checks ORDER BY id");
assert.ok(checks.length >= 4, "each 10-min check logged");
assert.ok(checks.some((c) => c.status === "serious" && c.alerted === 1), "the alerting check is marked");
const h2 = await (await get("/api/health", "dash")).json();
assert.equal(h2.uptime.outages.length, 1, "outage period reconstructed");
assert.ok(h2.uptime.outages[0].end, "outage has an end (recovered)");
assert.ok(h2.uptime.outages[0].alerted);
assert.match(h2.uptime.outages[0].reasons.join(), /failed/);
assert.ok(h2.uptime.uptime24h < 1 && h2.uptime.uptime24h > 0);
// Checks are logged even with alerts turned off.
const nChecks = checks.length; const savedAlert = env.ALERT_CHAT_ID; delete env.ALERT_CHAT_ID;
await tick();
assert.equal(env.DB.q("SELECT COUNT(*) n FROM health_checks")[0].n, nChecks + 1);
env.ALERT_CHAT_ID = savedAlert;

// 20. Smart meme bank: picks lines that fit the chat's mood, skips ones the bot just used.
{
  const { pickMemes, detectMoods, detectLanguage, MEMES } = await import("../src/memes.js");
  const tags = (p) => p.memes.map((m) => m[3]);
  const fail = pickMemes("exam lo fail ayyanu ra");
  assert.deepEqual(fail.moods.slice(0, 2).sort(), ["exam", "fail"]);
  assert.ok(tags(fail).every((t) => /fail|exam/.test(t)), "only fail/exam memes for a failed exam");
  assert.ok(pickMemes("who ate my biryani").memes.some((m) => m[0].startsWith("Rasode")));
  assert.ok(pickMemes("salary nahi aayi", ["[Sam]: rent kab dena hai"]).moods.includes("money"));
  assert.ok(!detectMoods("order chesa").stress, "short words match whole words only ('dar' ≠ 'order')");
  assert.equal(detectLanguage("enti ra idi, nuvvu cheppu"), "te");
  assert.equal(detectLanguage("kya bhai, abhi nahi"), "hi");
  const used = pickMemes("Monday meeting again", ["Ye dukh kaahe khatam nahi hota be 😩"]);
  assert.ok(!used.memes.some((m) => m[0].startsWith("Ye dukh")), "skips a meme the bot just used");
  assert.equal(pickMemes("hello").memes.length, 0, "neutral chat gets no forced memes");
  assert.deepEqual(pickMemes("exam lo fail"), pickMemes("exam lo fail"), "same message, same picks");
  assert.ok(MEMES.length >= 300, "bank has 300+ memes");
  assert.equal(new Set(MEMES.map((m) => m[0])).size, MEMES.length, "no duplicate memes");
  const MOODS = new Set(Object.keys((await import("../src/memes.js")).MOOD_WORDS));
  assert.ok(MEMES.every((m) => m[3].split(" ").every((t) => MOODS.has(t))), "every meme mood is a known mood");
  assert.ok(pickMemes("x").memes.length <= 5 && MEMES.every((m) => m.length === 5 && /^(te|hi|en|any)$/.test(m[2])), "bank entries well-formed");
}

// 21. Memes added by people: /meme in Telegram, bulk add on the dashboard, AI auto-tagging.
{
  const { parseLine, parseBatch, tagMemes } = await import("../src/meme-store.js");
  assert.deepEqual(parseLine('1. "Thaggedhe Le" - when someone won\'t back down'), { line: "Thaggedhe Le", when: "when someone won't back down" });
  assert.equal(parseBatch("a meme\n\nA MEME\nanother one").length, 2, "blank lines and duplicates dropped");
  globalThis.AI_TEXT = '[{"source":"Pokiri","lang":"te","moods":["boast","banana","commit"],"when":"never backing out"}]';
  const [t] = await tagMemes(env, [{ line: "Okkasari fix ayithe", when: "" }]);
  assert.equal(t.source, "Pokiri");
  assert.deepEqual(t.moods, ["boast", "commit"], "unknown moods dropped");
  assert.ok(t.tagged);
  globalThis.AI_TEXT = "not json lol";
  const [g] = await tagMemes(env, [{ line: "exam lo fail ayyanu", when: "" }]);
  assert.ok(!g.tagged && g.moods.includes("fail"), "keyword guess when the AI returns junk");

  globalThis.AI_TEXT = '[{"source":"group inside joke","lang":"te","moods":["food","roast"],"when":"when Ravi orders biryani"}]';
  await send(cmd("/meme Ravi's third biryani - when Ravi orders food"));
  assert.match(lastText(), /Meme saved ✅/);
  assert.equal(env.DB.q("SELECT moods FROM memes")[0].moods, "food roast");
  await send(cmd("/meme ravi's  third biryani"));
  assert.match(lastText(), /Already know/);
  await send(cmd("/meme Thaggedhe Le"));
  assert.match(lastText(), /built-in/);
  globalThis.AI_TEXT = '[{"source":"group inside joke","lang":"en","moods":["sleep"],"when":"late"}]';
  await send(cmd("/meme", { reply_to_message: { message_id: 5, text: "I'm 5 minutes away", from: { id: 2, first_name: "Priya" } } }));
  assert.match(lastText(), /5 minutes away/, "replying with /meme saves that message");

  globalThis.AI_TEXT = undefined;
  await send(mention("@funny_bot biryani order chesava"));
  const ai = calls.filter((c) => c.url.includes("groq") || c.url.includes("generativelanguage")).at(-1);
  assert.match(ai.body.messages[1].content, /Ravi's third biryani/, "group-added meme offered in a food chat");

  await send(cmd("/unmeme Ravi's third", { from: { id: 3, first_name: "Sam" } }));
  assert.match(lastText(), /Only the person/);
  await send(cmd("/unmeme Ravi's third"));
  assert.match(lastText(), /Removed/);
  await send(cmd("/memes"));
  assert.match(lastText(), /Meme bank: \d+ total/);

  const call = (path, method = "GET", body) =>
    worker.fetch(new Request("https://w.example" + path, { method, headers: { authorization: "Bearer dash", "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined }), env, { waitUntil() {} });
  assert.equal((await worker.fetch(new Request("https://w.example/api/memes"), env, { waitUntil() {} })).status, 403, "meme API needs the key");
  globalThis.AI_TEXT = '[{"source":"The Office","lang":"en","moods":["work"],"when":"meetings"},{"source":"viral meme","lang":"any","moods":["fail"],"when":"flops"}]';
  const prev = await (await call("/api/memes/tag", "POST", { text: "Ugh, meetings\nBig flop energy - when it flops" })).json();
  assert.equal(prev.items.length, 2);
  assert.equal(prev.items[0].source, "The Office");
  prev.items[1].moods = ["fail", "hacker"];
  const saved = await (await call("/api/memes", "POST", { items: prev.items })).json();
  assert.equal(saved.added, 2);
  const list = await (await call("/api/memes")).json();
  assert.ok(list.builtIn >= 300);
  assert.equal(list.items[0].moods, "fail", "unknown moods stripped on save");
  assert.equal((await (await call("/api/memes?id=" + list.items[0].id, "DELETE")).json()).removed, true);
  globalThis.AI_TEXT = undefined;
}

// 22. Banter: comeback mode when the bot is roasted, rotating examples.
{
  const { isRoastingBot, buildPersona } = await import("../src/persona.js");
  const { pickExamples, EXAMPLES } = await import("../src/examples.js");
  assert.ok(isRoastingBot("nuvvu waste ra"));
  assert.ok(isRoastingBot("you're so boring"));
  assert.ok(isRoastingBot("cringe", true), "a reply to the bot counts");
  assert.ok(!isRoastingBot("this exam is useless lol"), "complaining about something else isn't a roast");
  assert.ok(EXAMPLES.length >= 20);
  assert.equal(pickExamples("hi").length, 6, "only 6 examples per reply");
  assert.equal(pickExamples("x", true).filter((e) => e.kind === "roast").length, 3, "comebacks favoured when roasted");
  assert.notDeepEqual(pickExamples("biryani"), pickExamples("exam tomorrow"), "examples vary per message");
  assert.match(buildPersona("b"), /BANTER PLAYBOOK/);
  // Swear words come only from the SPICE_WORDS secret (placeholders here), never from the code.
  const { setSpice } = await import("../src/persona.js");
  assert.doesNotMatch(buildPersona("b"), /SWEARING \(/, "clean when no secret is set");
  setSpice("zonk, bleep word");
  assert.match(buildPersona("b"), /zonk, bleep word/);
  assert.doesNotMatch(buildPersona("b", { clean: true }), /zonk/, "birthday wishes stay clean");
  assert.ok(isRoastingBot("zonk", true) && isRoastingBot("nuvvu bleep word ra"), "their swear words aimed at the bot trigger comebacks");
  assert.ok(!isRoastingBot("zonkers party tonight"), "whole words only");
  setSpice("");
  calls.length = 0;
  await send(mention("@funny_bot you are the most boring bot"));
  const ai = calls.find((c) => c.url.includes("groq"));
  assert.match(ai.body.messages[1].content, /COMEBACK MODE/);
  calls.length = 0;
  await send(mention("@funny_bot biryani evening?"));
  assert.doesNotMatch(calls.find((c) => c.url.includes("groq")).body.messages[1].content, /COMEBACK MODE/);
}

console.log("All tests passed ✅");
