// /nick, /birthday, /birthdays, /forgetme, /meme, /unmeme, /memes. Members set their own details; a group admin can
// set them for someone else by replying to that person's message with the command.
import { MEMBERS, parseBirthday, formatBirthday, upcoming } from "./members.js";
import { tg } from "./telegram.js";
import { parseLine, tagMemes, addMemes, countToday, findMeme, removeMeme, listMemes, builtInCount, DAILY_LIMIT } from "./meme-store.js";

const KNOWN = new Set(["nick", "birthday", "birthdays", "forgetme", "meme", "unmeme", "memes"]);

// Returns the command name if this message is one of our commands, else null.
export function parseCommand(msg, botName) {
  const e = (msg.entities || []).find((x) => x.type === "bot_command" && x.offset === 0);
  if (!e) return null;
  const [cmd, target] = msg.text.slice(1, e.length).toLowerCase().split("@");
  if (target && target !== botName) return null; // meant for another bot
  return KNOWN.has(cmd) ? { cmd, arg: msg.text.slice(e.length).trim() } : null;
}

export async function handleCommand(msg, env, { cmd, arg }, displayName) {
  const reply = (text) =>
    tg(env, "sendMessage", {
      chat_id: msg.chat.id,
      ...(msg.is_topic_message ? { message_thread_id: msg.message_thread_id } : {}),
      text,
      reply_parameters: { message_id: msg.message_id, allow_sending_without_reply: true },
    });

  if (msg.chat.type === "private") return reply("Ee commands group lo use cheyyi bro 🙂 Nicknames and birthdays are saved per group.");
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

  if (cmd === "forgetme") {
    const gone = await MEMBERS.forget(env.DB, chatId, me.id);
    return reply(gone ? "Deleted ✅ Nee nickname, birthday anni marchipoyanu." : "Nothing saved for you here anyway 🙂");
  }

  const isAdmin = async () => {
    const st = (await tg(env, "getChatMember", { chat_id: chatId, user_id: msg.from.id }))?.result?.status;
    return st === "creator" || st === "administrator";
  };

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
