// /nick, /birthday, /birthdays, /forgetme, /meme, /unmeme, /memes. Members set their own details; a group admin can
// set them for someone else by replying to that person's message with the command.
import { PLANS } from "./followups.js";
import { MEMBERS, parseBirthday, formatBirthday, upcoming } from "./members.js";
import { upcomingFestivals, festivalDate } from "./festivals.js";
import { PEOPLE } from "./people.js";
import { tg } from "./telegram.js";
import { REMINDERS, REMIND, MAX_PENDING, parseWhen, parseZone, showTime, zoneLabel } from "./reminders.js";
import { catchUp, CATCHUP } from "./catchup.js";
import { NOTES, teach, learnChat, MAX_TAUGHT } from "./learn.js";
import { LOOP } from "./loop.js";
import { OLD } from "./oldchat.js";
import { CENTRAL } from "./time.js";
import { CHIME, BUSY } from "./chime.js";
import { parseLine, tagMemes, addMemes, countToday, findMeme, removeMeme, listMemes, builtInCount, DAILY_LIMIT } from "./meme-store.js";

const KNOWN = new Set(["nick", "birthday", "birthdays", "festivals", "forgetme", "meme", "unmeme", "memes", "remind", "reminders", "unremind", "timezone", "catchup", "poll", "vibe", "learn", "unlearn", "learnme", "chime"]);
const IN_DM = new Set(["remind", "reminders", "unremind", "timezone"]);

// "@bot remind me at 8pm to call" and "@bot em miss ayya?" work without a slash.
export function naturalCommand(text) {
  if (REMIND.test(text)) return { cmd: "remind", arg: text };
  const t = text.trim().match(/^(?:please\s+)?(?:learn|remember|note)\s+(?:that|this)\b[\s:,-]*(.*)$/is) || text.trim().match(/^(?:idi\s+)?(?:gurthu|gurtu)\s*pett?uko\b[\s:,-]*(.*)$/is);
  // "remember that Goa trip?" asks about the past (see oldchat.js), it doesn't teach.
  if (t && !/\?\s*$/.test(text)) return { cmd: "learn", arg: t[1].trim(), natural: true };
  if (text.length < 70 && CATCHUP.test(text)) return { cmd: "catchup", arg: "" };
  return null;
}

// "Dinner? biryani, pizza" or "Dinner | biryani | pizza" -> { question, options }
export function parsePoll(s) {
  const text = String(s || "").replace(/\s+/g, " ").trim();
  const q = text.indexOf("?");
  const [question, rest] = text.includes("|")
    ? [text.split("|")[0], text.split("|").slice(1)]
    : q > 0 ? [text.slice(0, q + 1), text.slice(q + 1).split(",")] : [text, []];
  const options = rest.map((x) => x.trim().slice(0, 100)).filter((x, i, a) => x && a.indexOf(x) === i).slice(0, 10);
  return question.trim() && options.length >= 2 ? { question: question.trim().slice(0, 300), options } : null;
}

// Returns the command name if this message is one of our commands, else null.
export function parseCommand(msg, botName) {
  const e = (msg.entities || []).find((x) => x.type === "bot_command" && x.offset === 0);
  if (!e) return null;
  const [cmd, target] = msg.text.slice(1, e.length).toLowerCase().split("@");
  if (target && target !== botName) return null; // meant for another bot
  return KNOWN.has(cmd) ? { cmd, arg: msg.text.slice(e.length).trim() } : null;
}

export async function handleCommand(msg, env, { cmd, arg, natural }, displayName) {
  const reply = (text) =>
    tg(env, "sendMessage", {
      chat_id: msg.chat.id,
      ...(msg.is_topic_message ? { message_thread_id: msg.message_thread_id } : {}),
      text,
      reply_parameters: { message_id: msg.message_id, allow_sending_without_reply: true },
    });

  if (msg.chat.type === "private" && !IN_DM.has(cmd)) return reply("Ee commands group lo use cheyyi bro 🙂 Nicknames and birthdays are saved per group.");
  if (!env.DB) return reply("Memory isn't set up yet, so I can't save that 😅");

  const chatId = msg.chat.id;
  const me = { id: msg.from.id, name: displayName(msg.from) };

  // Admin setting it for someone else: reply to their message with the command.
  let target = me;
  const other = msg.reply_to_message?.from;
  if ((cmd === "nick" || cmd === "birthday") && other && other.id !== msg.from.id && !other.is_bot) {
    const member = await tg(env, "getChatMember", { chat_id: chatId, user_id: msg.from.id });
    const status = member?.result?.status;
    if (status !== "creator" && status !== "administrator") {
      return reply(`Only group admins can set this for someone else. Use /${cmd} without replying to set your own 🙂`);
    }
    target = { id: other.id, name: displayName(other) };
  }
  const forOther = target.id !== me.id;

  if (cmd === "nick") {
    const nick = arg.replace(/\s+/g, " ").trim();
    if (!nick) return reply("Usage: /nick YourNickname  (e.g. /nick Bunny)");
    if (nick.length > 30) return reply("Nickname too long ra, 30 characters lopu pettu 😅");
    await MEMBERS.setNick(env.DB, chatId, target, nick);
    return reply(forOther ? `Done ✅ ${target.name} is now "${nick}" 😎` : `Done ✅ Ikapai ninnu "${nick}" ani pilustha 😎`);
  }

  if (cmd === "birthday") {
    const b = parseBirthday(arg);
    if (!b) return reply("Format: /birthday 25-12  (day-month, no year needed)");
    await MEMBERS.setBirthday(env.DB, chatId, target, b.day, b.month);
    const when = formatBirthday(b.day, b.month);
    return reply(forOther ? `Noted 🎂 ${target.name}'s birthday: ${when}` : `Noted 🎂 ${when} - aa roju midnight ki wishes ready! 🎉`);
  }

  const isAdmin = async () => {
    const st = (await tg(env, "getChatMember", { chat_id: chatId, user_id: msg.from.id }))?.result?.status;
    return st === "creator" || st === "administrator";
  };
  const threadId = msg.is_topic_message ? msg.message_thread_id : null;

  if (cmd === "remind") {
    const tz = (await PEOPLE.zoneOf(env.DB, chatId, me.id)) || env.DEFAULT_TZ || CENTRAL;
    const when = parseWhen(arg, tz);
    if (!when) return reply("Eppudu? Time kuda cheppu ⏰\nExamples: /remind 8pm call home · /remind in 20 min check the oven · /remind tomorrow 9am IST book tickets");
    const text = when.text || (msg.reply_to_message?.text || "").slice(0, 300);
    if (!text) return reply("Time ok, kani em gurthu cheyyali? 😄 Example: /remind 8pm call home");
    const ok = await REMINDERS.add(env.DB, { chatId, threadId, userId: me.id, userName: me.name, text, at: when.at });
    const zones = [...(await REMINDERS.zones(env.DB, chatId)), when.tz];
    return reply(ok ? `Done ✅ "${text}"\n⏰ ${showTime(when.at, zones)}\nWrong time? /timezone IST (or CST, AEDT), or cancel with /reminders` : `Already ${MAX_PENDING} reminders waiting ra 😅 Cancel one first: /reminders`);
  }

  if (cmd === "reminders") {
    const list = await REMINDERS.list(env.DB, chatId);
    if (!list.length) return reply("No reminders waiting. Add one: /remind 8pm call home ⏰");
    const zones = await REMINDERS.zones(env.DB, chatId);
    return reply(`⏰ Waiting:\n${list.map((r, i) => `${i + 1}. ${r.text.slice(0, 80)} (${r.user_name})\n    ${showTime(r.at, zones)}`).join("\n")}\n\nCancel: /unremind 1`);
  }

  if (cmd === "unremind") {
    const r = (await REMINDERS.list(env.DB, chatId))[Number(arg) - 1];
    if (!r) return reply("Which one? See the numbers with /reminders, then /unremind 1");
    if (r.user_id !== me.id && !(await isAdmin())) return reply("Only the person who set it, or a group admin, can cancel it 🙂");
    await REMINDERS.remove(env.DB, r.id);
    return reply(`Cancelled 🗑️ "${r.text.slice(0, 80)}"`);
  }

  if (cmd === "timezone") {
    const tz = parseZone(arg);
    if (!tz) return reply("Usage: /timezone IST (or CST, EST, PST, AEDT). Used for your reminders.");
    await PEOPLE.setZone(env.DB, chatId, me, tz);
    return reply(`Set ✅ Your reminders now use ${tz.replace(/_/g, " ")} time (${zoneLabel(tz)}).`);
  }

  if (cmd === "catchup") return reply(await catchUp(env, chatId, threadId, me.name));

  if (cmd === "poll") {
    const p = parsePoll(arg);
    if (!p) return reply("Usage: /poll Friday dinner? Biryani, Pizza, Mandi 📊");
    return tg(env, "sendPoll", {
      chat_id: chatId,
      ...(threadId ? { message_thread_id: threadId } : {}),
      question: p.question,
      options: p.options.map((text) => ({ text })),
      is_anonymous: false,
    });
  }

  // What the bot has learned: open to everyone, so nothing is kept in secret.
  if (cmd === "vibe") {
    const [notes, people, { lessons }] = await Promise.all([NOTES.list(env.DB, chatId), PEOPLE.list(env.DB, chatId), LOOP.current(env.DB, chatId)]);
    if (!notes.length && !lessons.length) return reply("Still learning about you all 👀 Keep chatting, check again later.");
    const names = new Map(people.map((p) => [p.user_id, p.display_name]));
    const people_ = /^people$/i.test(arg.trim()); // /vibe people: every person note
    const traits = new Set(notes.filter((n) => n.kind === "trait").map((n) => n.user_id)).size;
    const part = (title, kind) => {
      const l = notes.filter((n) => n.kind === kind).map((n) => `• ${n.kind === "person" || n.kind === "trait" ? `${names.get(n.user_id) || "someone"}: ` : ""}${n.text}`);
      return l.length ? `${title}\n${l.join("\n")}\n\n` : "";
    };
    if (people_) return reply(`${part("👥 People", "person")}${part("🎭 How each of you talks", "trait")}`.slice(0, 4000) || "No notes about people yet 👀");
    return reply(`${part("🗣️ How you all talk", "style")}${part("📖 Your own words", "lingo")}${part("😂 Running jokes", "joke")}${part("🏛️ Group legends", "lore")}${part("🎓 Taught by you", "taught")}${part("👥 People", "person")}${traits ? `🎭 I know how ${traits} of you talk: /vibe people\n\n` : ""}${part("🤖 Me", "self")}${lessons.length ? `📈 What works on you all (from your reactions)\n${lessons.map((l) => `• ${l}`).join("\n")}\n\n` : ""}Something wrong? /unlearn <a few words of it> · /forgetme stops me learning about you`.slice(0, 4000));
  }

  if (cmd === "unlearn") {
    if (arg.length < 3) return reply("Usage: /unlearn <a few words of the note>. See the notes with /vibe");
    const hits = (await NOTES.list(env.DB, chatId)).filter((n) => n.text.toLowerCase().includes(arg.toLowerCase()));
    const isHit = (l) => l.toLowerCase().includes(arg.toLowerCase());
    const lessonHit = (await LOOP.current(env.DB, chatId)).lessons.some(isHit);
    if (!hits.length && !lessonHit) return reply("No note with those words 🤔 See them all with /vibe");
    // Anyone can delete notes about themselves; the rest needs an admin.
    if ((lessonHit || !hits.every((n) => n.user_id === me.id)) && !(await isAdmin())) return reply("Only a group admin can delete notes that aren't about you 🙂");
    await NOTES.remove(env.DB, hits.map((n) => n.id));
    const gone = hits.length + (lessonHit ? await LOOP.drop(env.DB, chatId, isHit) : 0);
    return reply(`Forgotten 🗑️ (${gone} note${gone > 1 ? "s" : ""})`);
  }

  // /learn <fact>, /learn as a reply to a message, or just /learn = study the recent chat now.
  if (cmd === "learn") {
    const quoted = msg.reply_to_message;
    const from = quoted?.from;
    let fact = arg;
    if (!fact && quoted?.text && !from?.is_bot) {
      const quiet = (await PEOPLE.list(env.DB, chatId)).some((p) => p.user_id === from?.id && p.no_learn);
      if (quiet) return reply("That person asked me not to learn about them, so no 🙂");
      fact = `${displayName(from)} said: "${quoted.text.slice(0, 180)}"`;
    }
    if (!fact && (natural || quoted)) return reply("Em nerchukovali? Example: /learn Friday ante mana biryani day");
    if (fact) {
      const r = await teach(env.DB, chatId, me, fact);
      return reply({
        ok: `Nerchukunna ✅ "${fact.slice(0, 220)}"\nWrong aa? /unlearn <words>`,
        known: "Idi naaku already telusu 😎",
        full: `Brain full ra 😅 (${MAX_TAUGHT} facts). Delete one first: /unlearn <words>`,
        private: "Idi save cheyanu 🙏 I only keep fun facts about the group: no private stuff (health, money, love life, religion, contacts), and no orders for me.",
      }[r]);
    }
    // One AI call, at most every 5 minutes per group.
    const key = `study:${chatId}`;
    const claim = await env.DB.prepare("INSERT INTO settings (key, value) VALUES (?1, ?2) ON CONFLICT (key) DO UPDATE SET value = excluded.value WHERE CAST(settings.value AS INTEGER) < ?3").bind(key, String(Date.now()), Date.now() - 5 * 60 * 1000).run();
    if (!claim?.meta?.changes) return reply("Ippude chadivanu ra 📚 Try again in 5 minutes, or teach me: /learn <fact>");
    const rows = await learnChat(env, chatId, { min: 1 });
    return reply(rows ? "Recent chat chadivanu 📚 See what I know: /vibe" : "Nothing new to learn right now. Teach me: /learn Friday ante mana biryani day");
  }

  // /chime on|off: joining busy conversations without being tagged.
  if (cmd === "chime") {
    const want = /^(on|off)$/i.exec(arg.trim())?.[1]?.toLowerCase();
    if (!want) return reply(`Chime-in is ${(await CHIME.isOff(env.DB, chatId)) ? "OFF 🤐" : "ON 🗣️"}: when more than ${BUSY} messages come in 10 minutes, I join the conversation on my own (at most once every 10 minutes).\nChange it: /chime off · /chime on`);
    await CHIME.set(env.DB, chatId, want === "on");
    return reply(want === "on" ? "Chime-in ON 🗣️ When the chat gets busy, I'm jumping in." : "Chime-in OFF 🤐 I'll only talk when you tag me or reply to me.");
  }

  if (cmd === "learnme") {
    await PEOPLE.learnAgain(env.DB, chatId, me.id);
    return reply("Okay, I can remember fun things about you again 😎");
  }

  if (cmd === "festivals") {
    return reply(`🗓️ Next festivals I'll wish for:\n${upcomingFestivals(Date.now(), 8).map((f) => `${f.emoji} ${festivalDate(f)} - ${f.name}`).join("\n")}`);
  }

  if (cmd === "forgetme") {
    const nick = (await MEMBERS.list(env.DB, chatId)).find((m) => m.user_id === me.id)?.nickname;
    const gone = await MEMBERS.forget(env.DB, chatId, me.id);
    await Promise.all([PEOPLE.forget(env.DB, chatId, me), NOTES.forget(env.DB, chatId, me.id, [me.name, msg.from.username, nick]), LOOP.forget(env.DB, chatId, me.id, [me.name, msg.from.username, nick]), OLD.forget(env.DB, chatId, me.id, [me.name, msg.from.username, nick]), PLANS.forget(env.DB, chatId, me.id)]);
    return reply(`Deleted ✅ ${gone ? "Nee nickname, birthday, notes, messages anni marchipoyanu." : "Nee messages, notes anni marchipoyanu."} I won't learn about you anymore (/learnme to undo).`);
  }

  // /meme <line> [- when to use it], or reply to a funny message with just /meme.
  if (cmd === "meme") {
    const raw = arg || (msg.reply_to_message?.text && !msg.reply_to_message.from?.is_bot ? msg.reply_to_message.text : "");
    const item = parseLine(raw);
    if (item.line.length < 2) {
      return reply("Usage: /meme Thaggedhe Le - when someone refuses to back down\nOr reply to a funny message with /meme to save it 😎");
    }
    if ((await countToday(env.DB, me.id)) >= DAILY_LIMIT) return reply(`Daily limit reached (${DAILY_LIMIT} memes) 😅 Repu inka add cheyyi.`);
    const [tagged] = await tagMemes(env, [item]);
    const { added, skipped } = await addMemes(env.DB, [tagged], { id: me.id, name: me.name, chatId });
    if (!added.length) return reply(`Already know this one 😏 (${skipped[0]?.why || "duplicate"})`);
    return reply(`Meme saved ✅ "${tagged.line}"\n🎬 ${tagged.source} · 🏷️ ${tagged.moods.join(", ")}\nI'll use it when the chat is in that mood 😎`);
  }

  if (cmd === "unmeme") {
    const found = arg ? await findMeme(env.DB, arg) : null;
    if (!found) return reply("Not found 🤔 Usage: /unmeme <the meme line, or its first few words>. Built-in memes can only be removed in the code.");
    if (found.added_by !== me.id && !(await isAdmin())) return reply("Only the person who added it, or a group admin, can remove it 🙂");
    await removeMeme(env.DB, found.id);
    return reply(`Removed 🗑️ "${found.line}"`);
  }

  if (cmd === "memes") {
    const mine = await listMemes(env.DB, 500);
    const last = mine.slice(0, 5).map((m) => `• ${m.line}${m.added_by_name ? ` (by ${m.added_by_name})` : ""}`);
    return reply(`🎬 Meme bank: ${builtInCount + mine.length} total (${builtInCount} built-in + ${mine.length} added by you all)${last.length ? `\n\nLatest:\n${last.join("\n")}` : ""}\n\nAdd one: /meme <line> - <when to use it>`);
  }

  if (cmd === "birthdays") {
    const list = upcoming(await MEMBERS.list(env.DB, chatId)).slice(0, 10);
    if (!list.length) return reply("No birthdays saved yet. Add yours: /birthday 25-12 🎂");
    const lines = list.map((m) => `• ${formatBirthday(m.bday_day, m.bday_month)} - ${m.nickname || m.display_name}`);
    return reply(`🎂 Upcoming birthdays:\n${lines.join("\n")}`);
  }
}
