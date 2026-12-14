// Health report for the HUNT's BOTS dashboard (page markup lives in dashboard.js).
// Checks: each Telegram bot (webhook queue, last delivery error), the D1 database, reply timings
// and failures from bot_events, the birthday job, and (on demand) each AI model.
import { EVENTS } from "./events.js";
import { PROVIDERS, ORDER, callProvider } from "./llm.js";
import { istToday, upcoming, formatBirthday } from "./members.js";
export { DASHBOARD_HTML } from "./dashboard.js";

const DAY = 24 * 60 * 60 * 1000;
const CUT_OFF_AFTER = 60 * 1000; // a reply still "running" after this was cut off by Cloudflare

async function tgCall(token, method) {
  try {
    const r = await fetch(`https://api.telegram.org/bot${token}/${method}`, { signal: AbortSignal.timeout(5000) });
    return await r.json();
  } catch (e) {
    return { ok: false, description: String(e) };
  }
}

// Never returns tokens; only public facts about each bot.
async function checkBot(token, main) {
  const [me, hook] = await Promise.all([tgCall(token, "getMe"), tgCall(token, "getWebhookInfo")]);
  if (!me.ok) return { main, ok: false, error: String(me.description || "getMe failed").slice(0, 120) };
  const h = hook.result || {};
  const lastErrorAgoMin = h.last_error_date ? Math.round((Date.now() / 1000 - h.last_error_date) / 60) : null;
  return {
    main,
    ok: true,
    username: me.result.username,
    name: me.result.first_name,
    mode: h.url ? "webhook" : "polling",
    webhookHost: h.url ? new URL(h.url).host : null,
    pending: h.pending_update_count ?? 0,
    lastError: h.last_error_message || null,
    lastErrorAgoMin,
    readsGroups: !!me.result.can_read_all_group_messages,
  };
}

async function checkDB(env) {
  if (!env.DB) return { ok: false, error: "no database bound" };
  const t = Date.now();
  try {
    await env.DB.prepare("SELECT 1").bind().all();
    return { ok: true, ms: Date.now() - t };
  } catch (e) {
    return { ok: false, error: String(e).slice(0, 120) };
  }
}

async function probeAI(env) {
  const messages = [{ role: "user", content: "Reply with just the word: ok" }];
  const jobs = [];
  for (const name of ORDER) {
    const p = PROVIDERS[name];
    for (const model of p.models(env)) {
      jobs.push(
        (async () => {
          if (!p.key(env)) return { provider: name, model, ok: false, error: "no key" };
          const t = Date.now();
          const r = await callProvider(name, env, messages, model);
          return { provider: name, model, ok: !!r.text, ms: Date.now() - t, status: r.status ?? 200, error: r.error ? String(r.error).slice(0, 120) : null };
        })(),
      );
    }
  }
  return Promise.all(jobs);
}

const pct = (arr, q) => {
  if (!arr.length) return null;
  const s = [...arr].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(q * s.length))];
};

const IST_MS = 5.5 * 60 * 60 * 1000;
const istDate = (ts) => new Date(ts + IST_MS).toISOString().slice(0, 10);
const rank = { good: 0, warning: 1, serious: 2, critical: 3 };

async function community(env) {
  try {
    const [members, memory] = await Promise.all([
      env.DB.prepare("SELECT * FROM members").bind().all(),
      env.DB.prepare("SELECT COUNT(*) AS n FROM messages").bind().all(),
    ]);
    const rows = members.results || [];
    const today = istToday();
    const next = upcoming(rows, today)[0];
    let inDays = null;
    if (next) {
      const y = today.year;
      const t = Date.UTC(y, today.month - 1, today.day);
      let d = Date.UTC(y, next.bday_month - 1, next.bday_day);
      if (d < t) d = Date.UTC(y + 1, next.bday_month - 1, next.bday_day);
      inDays = Math.round((d - t) / DAY);
    }
    return {
      members: rows.length,
      nicknames: rows.filter((r) => r.nickname).length,
      birthdays: rows.filter((r) => r.bday_day).length,
      memoryMessages: memory.results?.[0]?.n ?? 0,
      nextBirthday: next ? { name: next.nickname || next.display_name, date: formatBirthday(next.bday_day, next.bday_month), inDays } : null,
    };
  } catch (e) {
    return { error: String(e).slice(0, 120) };
  }
}

async function alertState(env) {
  if (!env.DB) return { enabled: false };
  try {
    const { results } = await env.DB.prepare("SELECT key, value FROM settings WHERE key LIKE 'alert_%'").bind().all();
    const m = Object.fromEntries((results || []).map((r) => [r.key, r.value]));
    return { enabled: !!env.ALERT_CHAT_ID, level: m.alert_level || "good", lastSentAt: m.alert_sent_at ? Number(m.alert_sent_at) : null };
  } catch {
    return { enabled: !!env.ALERT_CHAT_ID };
  }
}

// windowMs: how far back failures count towards the status (24 h on the dashboard, 30 min for alerts).
export async function healthReport(env, { probe = false, windowMs = DAY, light = false } = {}) {
  const now = Date.now();
  const tokens = [env.TELEGRAM_BOT_TOKEN, ...String(env.MONITOR_BOT_TOKENS || "").split(",").map((s) => s.trim())].filter(Boolean);
  const [bots, db, ai] = await Promise.all([
    Promise.all(tokens.map((t, i) => checkBot(t, i === 0))),
    checkDB(env),
    probe ? probeAI(env) : null,
  ]);

  let events = [];
  if (db.ok) {
    try {
      events = await EVENTS.since(env.DB, now - 7 * DAY);
    } catch (e) {
      db.ok = false;
      db.error = "bot_events: " + String(e).slice(0, 100);
    }
  }
  const state = (e) => (e.ok === 1 ? "sent" : e.ok === 0 ? "failed" : now - e.ts > CUT_OFF_AFTER ? "cut_off" : "running");
  const isReply = (e) => e.kind === "reply" || e.kind === "welcome" || e.kind === "command";
  const replies7 = events.filter(isReply);
  const replies = replies7.filter((e) => e.ts >= now - windowMs);
  const sent = replies.filter((e) => state(e) === "sent");
  const failed = replies.filter((e) => state(e) === "failed");
  const cutOff = replies.filter((e) => state(e) === "cut_off");
  const times = sent.map((e) => e.total_ms).filter((x) => x != null);
  const delivery = replies.map((e) => e.delivery_ms).filter((x) => x != null);
  const byModel = {};
  for (const e of sent) if (e.model) byModel[`${e.provider}/${e.model}`] = (byModel[`${e.provider}/${e.model}`] || 0) + 1;
  const finished = sent.length + failed.length + cutOff.length;
  const done7 = replies7.filter((e) => state(e) !== "running");
  const sent7 = done7.filter((e) => state(e) === "sent");

  const summary = {
    total: replies.length,
    sent: sent.length,
    failed: failed.length,
    cutOff: cutOff.length,
    successRate: finished ? sent.length / finished : null,
    availability7d: done7.length ? sent7.length / done7.length : null,
    replies7d: replies7.length,
    p50: pct(times, 0.5),
    p95: pct(times, 0.95),
    deliveryP95: pct(delivery, 0.95),
    fallbacks: sent.filter((e) => e.failed_attempts).length,
    byModel,
  };

  // Overall status: critical > serious > warning > good, with the reasons.
  const problems = [];
  for (const b of bots) {
    if (!b.ok) problems.push(["critical", `Bot unreachable: ${b.error}`]);
    else if (b.mode === "webhook" && b.pending > 5) problems.push(["serious", `@${b.username}: ${b.pending} updates waiting in Telegram`]);
    else if (b.mode === "webhook" && b.lastError && b.lastErrorAgoMin < 60) problems.push(["serious", `@${b.username}: Telegram delivery error ${b.lastErrorAgoMin} min ago`]);
    else if (b.mode === "polling" && b.pending > 0) problems.push(["warning", `@${b.username}: ${b.pending} updates unread (is the program that polls it running?)`]);
  }
  if (!db.ok) problems.push(["critical", `Database: ${db.error}`]);
  if (summary.cutOff) problems.push(["serious", `${summary.cutOff} repl${summary.cutOff === 1 ? "y was" : "ies were"} cut off before finishing`]);
  if (summary.failed) problems.push(["serious", `${summary.failed} repl${summary.failed === 1 ? "y" : "ies"} failed`]);
  if (summary.p95 != null && summary.p95 > 15000) problems.push(["warning", `Slow replies: 95% take up to ${(summary.p95 / 1000).toFixed(1)} s`]);
  if (ai) for (const a of ai) if (!a.ok) problems.push(["warning", `AI ${a.model}: ${a.error || a.status}`]);
  const status = problems.reduce((s, [lvl]) => (rank[lvl] > rank[s] ? lvl : s), "good");
  const report = { generatedAt: now, status, problems: problems.map(([level, text]) => ({ level, text })), bots, db, summary };
  if (light) return report;

  // 7-day daily trend (IST days) and a weekday x hour activity heatmap (IST).
  const days = [];
  for (let i = 6; i >= 0; i--) days.push(istDate(now - i * DAY));
  const daily = days.map((date) => ({ date, sent: 0, failed: 0, cutOff: 0 }));
  const heat = Array.from({ length: 7 }, () => Array(24).fill(0));
  for (const e of replies7) {
    const d = daily.find((x) => x.date === istDate(e.ts));
    const st = state(e);
    if (d) st === "sent" ? d.sent++ : st === "failed" ? d.failed++ : st === "cut_off" ? d.cutOff++ : 0;
    const ist = new Date(e.ts + IST_MS);
    heat[(ist.getUTCDay() + 6) % 7][ist.getUTCHours()]++;
  }
  const incidents = replies7
    .filter((e) => state(e) === "failed" || state(e) === "cut_off")
    .slice(0, 20)
    .map((e) => ({ ts: e.ts, kind: e.kind, state: state(e), note: e.note, fallback: e.failed_attempts }));
  const birthday = events.find((e) => e.kind === "birthday_run") || null;
  const [comm, alerts] = await Promise.all([db.ok ? community(env) : null, alertState(env)]);

  return {
    ...report,
    ai,
    models: ORDER.flatMap((n) => (PROVIDERS[n].key(env) ? PROVIDERS[n].models(env).map((m) => `${n}/${m}`) : [])),
    daily,
    heat,
    incidents,
    community: comm,
    alerts,
    birthday: birthday && { ts: birthday.ts, state: state(birthday), note: birthday.note },
    recent: events.slice(0, 200).map((e) => ({
      ts: e.ts,
      kind: e.kind,
      state: state(e),
      chatType: e.chat_type,
      totalMs: e.total_ms,
      llmMs: e.llm_ms,
      deliveryMs: e.delivery_ms,
      model: e.model,
      fallback: e.failed_attempts ? JSON.parse(e.failed_attempts).map((a) => `${a.model}: ${a.error || a.status}`).join("; ") : null,
      note: e.note,
    })),
  };
}
