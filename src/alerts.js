// Telegram alerts for the bot owner. Every 10 minutes (cron) the health is checked over the last
// 30 minutes; a DM is sent only when the level changes (healthy -> problem, or problem -> recovered),
// so there is no spam. Turn on by setting the ALERT_CHAT_ID secret to your Telegram user id
// (you must have pressed Start in a DM with the bot once).
import { healthReport } from "./health.js";
import { tg, escapeHtml } from "./telegram.js";

const ALERTABLE = new Set(["serious", "critical"]);
const ICON = { good: "🟢", warning: "🟡", serious: "🟠", critical: "🔴" };
const TITLE = { good: "All systems operational", warning: "Degraded performance", serious: "Needs attention", critical: "Service down" };

async function getSetting(db, key) {
  const { results } = await db.prepare("SELECT value FROM settings WHERE key = ?1").bind(key).all();
  return results?.[0]?.value ?? null;
}
async function setSetting(db, key, value) {
  await db.prepare("INSERT INTO settings (key, value) VALUES (?1, ?2) ON CONFLICT (key) DO UPDATE SET value = excluded.value").bind(key, String(value)).run();
}

export function alertText(report, env, test = false) {
  const lines = [`${ICON[report.status]} <b>HUNT's BOTS — ${TITLE[report.status]}</b>${test ? " (test alert)" : ""}`];
  for (const p of report.problems.slice(0, 6)) lines.push(`• ${escapeHtml(p.text)}`);
  if (!report.problems.length) lines.push("Every check is passing.");
  if (env.DASHBOARD_URL) lines.push(`\n<a href="${escapeHtml(env.DASHBOARD_URL)}">Open dashboard</a>`);
  return lines.join("\n");
}

export async function sendAlert(env, report, test = false) {
  return tg(env, "sendMessage", { chat_id: env.ALERT_CHAT_ID, text: alertText(report, env, test), parse_mode: "HTML", link_preview_options: { is_disabled: true } });
}

// Every check is saved (table health_checks) so the dashboard can show outages after they end.
async function logCheck(db, report, alerted) {
  try {
    await db.batch([
      db.prepare("INSERT INTO health_checks (ts, status, problems, alerted) VALUES (?1, ?2, ?3, ?4)").bind(Date.now(), report.status, report.problems.length ? JSON.stringify(report.problems) : null, alerted ? 1 : 0),
      db.prepare("DELETE FROM health_checks WHERE ts < ?1").bind(Date.now() - 8 * 24 * 60 * 60 * 1000),
    ]);
  } catch (e) {
    console.error("health check log failed", e);
  }
}

export async function checkAndAlert(env) {
  if (!env.DB) return null;
  const report = await healthReport(env, { windowMs: 30 * 60 * 1000, light: true });
  const now = ALERTABLE.has(report.status) ? report.status : "good";
  const before = (await getSetting(env.DB, "alert_level")) || "good";
  let sent = null;
  if (env.ALERT_CHAT_ID && now !== before) {
    sent = await sendAlert(env, now === "good" ? { ...report, status: "good", problems: [] } : report);
    if (sent?.ok) {
      await setSetting(env.DB, "alert_level", now);
      await setSetting(env.DB, "alert_sent_at", Date.now());
    }
    console.log(JSON.stringify({ alert: `${before} -> ${now}`, sent: !!sent?.ok, problems: report.problems }));
  }
  await logCheck(env.DB, report, !!sent?.ok);
  return env.ALERT_CHAT_ID && now !== before ? now : null;
}
