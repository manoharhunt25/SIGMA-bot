// Nicknames and birthdays (Cloudflare D1). Members set their own; admins can set them for others.

export const MEMBERS = {
  async setNick(db, chatId, user, nickname) {
    await db
      .prepare(
        `INSERT INTO members (chat_id, user_id, display_name, nickname) VALUES (?1, ?2, ?3, ?4)
         ON CONFLICT (chat_id, user_id) DO UPDATE SET nickname = excluded.nickname, display_name = excluded.display_name`,
      )
      .bind(chatId, user.id, user.name, nickname)
      .run();
  },

  async setBirthday(db, chatId, user, day, month) {
    await db
      .prepare(
        `INSERT INTO members (chat_id, user_id, display_name, bday_day, bday_month) VALUES (?1, ?2, ?3, ?4, ?5)
         ON CONFLICT (chat_id, user_id) DO UPDATE SET bday_day = excluded.bday_day, bday_month = excluded.bday_month,
           display_name = excluded.display_name, last_wished_year = NULL`,
      )
      .bind(chatId, user.id, user.name, day, month)
      .run();
  },

  async forget(db, chatId, userId) {
    const r = await db.prepare(`DELETE FROM members WHERE chat_id = ?1 AND user_id = ?2`).bind(chatId, userId).run();
    return (r?.meta?.changes ?? 0) > 0;
  },

  async list(db, chatId) {
    if (!db) return [];
    try {
      const { results } = await db.prepare(`SELECT * FROM members WHERE chat_id = ?1`).bind(chatId).all();
      return results || [];
    } catch (e) {
      console.error("members read failed", e);
      return [];
    }
  },

  // Everyone (in every chat) whose birthday is on one of the given dates and who wasn't wished this year.
  async birthdaysOn(db, dates, year) {
    const out = [];
    for (const { day, month } of dates) {
      const { results } = await db
        .prepare(
          `SELECT * FROM members WHERE bday_day = ?1 AND bday_month = ?2
           AND (last_wished_year IS NULL OR last_wished_year < ?3)`,
        )
        .bind(day, month, year)
        .all();
      out.push(...(results || []));
    }
    return out;
  },

  async markWished(db, chatId, userId, year) {
    await db.prepare(`UPDATE members SET last_wished_year = ?3 WHERE chat_id = ?1 AND user_id = ?2`).bind(chatId, userId, year).run();
  },
};

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAYS_IN = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

// "25-12", "25/12", "25.12", "25 12" -> { day: 25, month: 12 }, or null if not a real date.
export function parseBirthday(s) {
  const m = String(s || "").trim().match(/^(\d{1,2})\s*[-/. ]\s*(\d{1,2})$/);
  if (!m) return null;
  const day = Number(m[1]);
  const month = Number(m[2]);
  if (month < 1 || month > 12 || day < 1 || day > DAYS_IN[month - 1]) return null;
  return { day, month };
}

export function formatBirthday(day, month) {
  return `${day} ${MONTHS[month - 1]}`;
}

// Today's date in India (IST = UTC+5:30), plus 29 Feb on 28 Feb of non-leap years.
export function istToday(now = new Date()) {
  const ist = new Date(now.getTime() + 5.5 * 60 * 60 * 1000);
  const day = ist.getUTCDate();
  const month = ist.getUTCMonth() + 1;
  const year = ist.getUTCFullYear();
  const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  const dates = [{ day, month }];
  if (day === 28 && month === 2 && !leap) dates.push({ day: 29, month: 2 });
  return { day, month, year, dates };
}

// Birthdays sorted by how soon they come, starting today.
export function upcoming(members, today = istToday()) {
  const key = (m) => {
    const d = (m.bday_month - today.month) * 31 + (m.bday_day - today.day);
    return d < 0 ? d + 12 * 31 : d;
  };
  return members.filter((m) => m.bday_day && m.bday_month).sort((a, b) => key(a) - key(b));
}
