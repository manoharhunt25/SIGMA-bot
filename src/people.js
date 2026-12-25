// Who's who: links a person's Telegram name, @username and nickname, so the bot never treats
// them as different people (or mistakes another bot for a member with a similar nickname).
import { tg } from "./telegram.js";

export const BOT_LABEL = "YOU (the bot)";
const nameOf = (u) => [u.first_name, u.last_name].filter(Boolean).join(" ") || u.username || "someone";

export const PEOPLE = {
  // Remembers the people in a message. Only writes when someone is new or changed their name.
  async saw(db, chatId, users) {
    const list = users.filter((u) => u?.id);
    if (!db || !list.length) return;
    try {
      await db.batch(list.map((u) => db
        .prepare(
          `INSERT INTO people (chat_id, user_id, display_name, username, is_bot) VALUES (?1, ?2, ?3, ?4, ?5)
           ON CONFLICT (chat_id, user_id) DO UPDATE SET display_name = excluded.display_name, username = excluded.username
           WHERE display_name IS NOT excluded.display_name OR username IS NOT excluded.username`,
        )
        .bind(chatId, u.id, nameOf(u), u.username || null, u.is_bot ? 1 : 0)));
    } catch (e) {
      console.error("people save failed", e);
    }
  },

  async list(db, chatId) {
    if (!db) return [];
    try {
      return (await db.prepare(`SELECT * FROM people WHERE chat_id = ?1`).bind(chatId).all()).results || [];
    } catch (e) {
      console.error("people read failed", e);
      return [];
    }
  },

  // /forgetme: deletes their messages from memory and keeps only their name with "don't learn about this person".
  async forget(db, chatId, user) {
    await db.batch([
      db.prepare("DELETE FROM messages WHERE chat_id = ?1 AND is_bot = 0 AND user_name = ?2").bind(chatId, user.name),
      db.prepare(`INSERT INTO people (chat_id, user_id, display_name, no_learn) VALUES (?1, ?2, ?3, 1)
        ON CONFLICT (chat_id, user_id) DO UPDATE SET username = NULL, tz = NULL, no_learn = 1`).bind(chatId, user.id, user.name),
    ]);
  },
  async learnAgain(db, chatId, userId) {
    await db.prepare("UPDATE people SET no_learn = 0 WHERE chat_id = ?1 AND user_id = ?2").bind(chatId, userId).run();
  },
  async setZone(db, chatId, user, tz) {
    await db.prepare(`INSERT INTO people (chat_id, user_id, display_name, tz) VALUES (?1, ?2, ?3, ?4)
      ON CONFLICT (chat_id, user_id) DO UPDATE SET tz = excluded.tz`).bind(chatId, user.id, user.name, tz).run();
  },
  async zoneOf(db, chatId, userId) {
    return (await db.prepare("SELECT tz FROM people WHERE chat_id = ?1 AND user_id = ?2").bind(chatId, userId).all()).results?.[0]?.tz || null;
  },

  // Looks up the @username of members who set a nickname before this table existed (a few per run).
  async backfill(env) {
    if (!env.DB) return;
    const { results } = await env.DB
      .prepare(`SELECT m.chat_id, m.user_id, m.display_name FROM members m LEFT JOIN people p
                ON p.chat_id = m.chat_id AND p.user_id = m.user_id WHERE p.user_id IS NULL LIMIT ?1`)
      .bind(10).all();
    for (const m of results || []) {
      const r = await tg(env, "getChatMember", { chat_id: m.chat_id, user_id: m.user_id }).catch(() => null);
      // Not found (left the group): keep the saved name so it isn't looked up again every run.
      await this.saw(env.DB, m.chat_id, [{ first_name: m.display_name, ...(r?.result?.user || {}), id: m.user_id }]);
    }
  },
};

// Merges people (names, @usernames) with members (nicknames): one entry per person.
export function roster(members = [], people = []) {
  const byId = new Map(people.map((p) => [p.user_id, { id: p.user_id, name: p.display_name, username: p.username, isBot: !!p.is_bot }]));
  for (const m of members) byId.set(m.user_id, { id: m.user_id, name: m.display_name, ...byId.get(m.user_id), nick: m.nickname || null });
  return [...byId.values()];
}

// "Arjun" -> "Arjun (Bunny)". Left alone when two people share the name.
export function label(name, who) {
  const same = who.filter((p) => p.name === name);
  return same.length === 1 && same[0].nick ? `${name} (${shortNick(same[0].nick)})` : name;
}
// "Bunny or Captain" -> "Bunny": the first nickname is enough next to a name; WHO'S WHO shows them all.
export const shortNick = (nick) => String(nick || "").split(/\s+or\s+|\s*[/,|]\s*/i)[0].trim() || nick;

// "@arjunron" -> "@arjunron (= Bunny)"; other bots are marked, so they aren't mixed up with members.
export function explainMentions(text, who, botName = "") {
  return String(text).replace(/(?<!\w)@([a-z]\w{3,31})\b/gi, (all, handle) => {
    const h = handle.toLowerCase();
    if (h === botName.toLowerCase()) return `${all} (= YOU)`;
    const p = who.find((x) => x.username?.toLowerCase() === h);
    if (p?.isBot || (!p && h.endsWith("bot"))) return `${all} (= another BOT, not a member)`;
    return p ? `${all} (= ${p.nick ? shortNick(p.nick) : p.name})` : all;
  });
}

export function rosterText(who, botName = "") {
  const lines = who
    .filter((p) => !p.isBot && (p.nick || p.username))
    .slice(0, 40)
    .map((p) => `- ${[p.name, p.username && `@${p.username}`, p.nick && `nickname "${p.nick}"`].filter(Boolean).join(" = ")}`);
  const bots = who.filter((p) => p.isBot && p.username?.toLowerCase() !== botName.toLowerCase()).map((p) => `@${p.username || p.name}`);
  if (bots.length) lines.push(`- Other BOTS, not members: ${bots.join(", ")}`);
  if (!lines.length) return "";
  return `WHO'S WHO (each line is ONE person; name, @username and nickname all mean them - call them by the nickname):\n${lines.join("\n")}`;
}

// The people named in this message (by name, @username or nickname), spelled out next to it.
export function mentionedPeople(text, who) {
  const said = ` ${String(text).toLowerCase().replace(/[^a-z0-9_]+/g, " ")} `;
  const has = (s) => {
    const k = String(s || "").toLowerCase().replace(/[^a-z0-9_]+/g, " ").trim();
    return k.length > 2 && said.includes(` ${k} `);
  };
  return who.filter((p) => !p.isBot && (has(p.name) || has(p.username) || has(p.name?.split(" ")[0]) || String(p.nick || "").split(/\s+or\s+(?:alias\s+)?|[/,|]/i).some(has)));
}
export function mentioned(text, who) {
  const hits = mentionedPeople(text, who);
  if (!hits.length) return "";
  return `PEOPLE IN THIS MESSAGE: ${hits.map((p) => `${p.nick ? `"${shortNick(p.nick)}" is the nickname of ` : ""}${p.name}${p.username ? ` (@${p.username})` : ""}`).join("; ")}. If they ask who someone is, say the real name.`;
}
