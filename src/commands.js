// /nick, /birthday, /birthdays, /forgetme. Members set their own details; a group admin can
// set them for someone else by replying to that person's message with the command.
import { MEMBERS, parseBirthday, formatBirthday, upcoming } from "./members.js";
import { tg } from "./telegram.js";

const KNOWN = new Set(["nick", "birthday", "birthdays", "forgetme"]);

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

  if (cmd === "birthdays") {
    const list = upcoming(await MEMBERS.list(env.DB, chatId)).slice(0, 10);
    if (!list.length) return reply("No birthdays saved yet. Add yours: /birthday 25-12 🎂");
    const lines = list.map((m) => `• ${formatBirthday(m.bday_day, m.bday_month)} - ${m.nickname || m.display_name}`);
    return reply(`🎂 Upcoming birthdays:\n${lines.join("\n")}`);
  }
}
