// AI quota tracking for the HUNT's BOTS dashboard.
// - Every AI call is logged in D1 (table ai_calls) with its token counts.
// - Groq sends its live limits in response headers (x-ratelimit-*); the latest snapshot is kept in settings.
// - Gemini sends no quota headers, and Google no longer publishes fixed free-tier numbers, so its limits
//   come from GEMINI_LIMITS (or the defaults below) and are corrected when a 429 names the real limit.
import { cloudflareReport } from "./meter.js";

const MIN = 60 * 1000;
const DAY = 24 * 60 * MIN;
const KEEP_MS = 3 * DAY;

// Published free-tier limits (rpm = requests/min, rpd = requests/day, tpm = tokens/min, tpd = tokens/day).
// Gemini figures are community-reported (Google adjusts them per project); override with the GEMINI_LIMITS
// var, e.g. "rpm=15,rpd=500,tpm=250000". Groq's rpd and tpm are replaced by its live headers.
export const DEFAULT_LIMITS = {
  gemini: { rpm: 15, rpd: 500, tpm: 250000, tpd: null, reset: "pt-midnight" },
  groq: { rpm: 30, rpd: 1000, tpm: 8000, tpd: 200000, reset: "rolling" },
};

function parseLimits(s) {
  const out = {};
  for (const part of String(s || "").split(",")) {
    const [k, v] = part.split("=").map((x) => x && x.trim());
    if (k && v && !Number.isNaN(Number(v))) out[k] = Number(v);
  }
  return out;
}
export function limitsFor(env, provider) {
  const base = { ...(DEFAULT_LIMITS[provider] || {}) };
  if (provider === "gemini") Object.assign(base, parseLimits(env.GEMINI_LIMITS));
  if (provider === "groq") Object.assign(base, parseLimits(env.GROQ_LIMITS));
  return base;
}

// "2m59.56s" / "7.66s" / "120ms" -> ms
export function parseDuration(s) {
  if (!s) return null;
  let ms = 0;
  for (const [, n, u] of String(s).matchAll(/([\d.]+)(ms|h|m|s)/g)) ms += Number(n) * { ms: 1, s: 1000, m: MIN, h: 60 * MIN }[u];
  return Math.round(ms);
}

// Reads Groq-style rate-limit headers. Returns null when the provider sends none.
export function readRateHeaders(headers) {
  const h = (k) => headers?.get?.(k);
  if (!h("x-ratelimit-limit-requests") && !h("x-ratelimit-limit-tokens")) return null;
  const num = (k) => (h(k) == null ? null : Number(h(k)));
  return {
    at: Date.now(),
    limitRequests: num("x-ratelimit-limit-requests"), // per day
    remainingRequests: num("x-ratelimit-remaining-requests"),
    resetRequestsMs: parseDuration(h("x-ratelimit-reset-requests")),
    limitTokens: num("x-ratelimit-limit-tokens"), // per minute
    remainingTokens: num("x-ratelimit-remaining-tokens"),
    resetTokensMs: parseDuration(h("x-ratelimit-reset-tokens")),
  };
}

// Gemini's 429 body names the quota it hit, e.g. quotaId "...PerDay..." with quotaValue "20".
export function readQuotaError(body) {
  const text = String(body || "");
  const value = text.match(/"quotaValue"\s*:\s*"?(\d+)/);
  const id = text.match(/"quotaId"\s*:\s*"([^"]+)"/);
  if (!value) return null;
  const q = id ? id[1] : "";
  const kind = /PerDay/i.test(q) ? (/Token/i.test(q) ? "tpd" : "rpd") : /PerMinute/i.test(q) ? (/Token/i.test(q) ? "tpm" : "rpm") : null;
  return kind ? { kind, value: Number(value[1]), quotaId: q, at: Date.now() } : null;
}

const rlKey = (provider, model) => `rl:${provider}/${model}`;
const qKey = (provider, model) => `quota:${provider}/${model}`;

// calls: [{ provider, model, ok, status, ms, tokensIn, tokensOut, rate, quota }]
export async function recordCalls(db, calls, source = "reply") {
  if (!db || !calls?.length) return;
  try {
    const now = Date.now();
    const stmts = calls.map((c) =>
      db
        .prepare("INSERT INTO ai_calls (ts, provider, model, ok, status, ms, tokens_in, tokens_out, source) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)")
        .bind(c.ts ?? now, c.provider, c.model, c.ok ? 1 : 0, c.status ?? null, c.ms ?? null, c.tokensIn ?? null, c.tokensOut ?? null, source),
    );
    const upsert = (k, v) => db.prepare("INSERT INTO settings (key, value) VALUES (?1, ?2) ON CONFLICT (key) DO UPDATE SET value = excluded.value").bind(k, JSON.stringify(v));
    for (const c of calls) {
      if (c.rate) stmts.push(upsert(rlKey(c.provider, c.model), c.rate));
      if (c.quota) stmts.push(upsert(qKey(c.provider, c.model) + ":" + c.quota.kind, c.quota));
    }
    stmts.push(db.prepare("DELETE FROM ai_calls WHERE ts < ?1").bind(now - KEEP_MS));
    await db.batch(stmts);
  } catch (e) {
    console.error("usage record failed", e);
  }
}

// Start of today in US Pacific time (when Gemini's daily quota resets), as a timestamp.
let pacific; // building the formatter is slow, so it is made once
export function pacificMidnight(now = Date.now()) {
  pacific ??= new Intl.DateTimeFormat("en-US", { timeZone: "America/Los_Angeles", hourCycle: "h23", hour: "numeric", minute: "numeric", second: "numeric" });
  const parts = Object.fromEntries(
    pacific
      .formatToParts(new Date(now))
      .map((p) => [p.type, Number(p.value)]),
  );
  return now - ((parts.hour * 60 + parts.minute) * 60 + parts.second) * 1000 - (now % 1000);
}

const level = (p) => (p == null ? "good" : p >= 1 ? "critical" : p >= 0.9 ? "serious" : p >= 0.7 ? "warning" : "good");

// models: [{ provider, model }] in failover order.
export async function usageReport(env, models, now = Date.now()) {
  const db = env.DB;
  if (!db) return { models: [], error: "no database bound" };
  const since = now - DAY;
  const ptStart = pacificMidnight(now);
  const [callsQ, settingsQ, cloudflare] = await Promise.all([
    db.prepare("SELECT ts, provider, model, ok, status, tokens_in, tokens_out FROM ai_calls WHERE ts >= ?1").bind(Math.min(since, ptStart)).all(),
    db.prepare("SELECT key, value FROM settings WHERE key LIKE 'rl:%' OR key LIKE 'quota:%'").bind().all(),
    cloudflareReport(db, now).catch((e) => (console.error("cloudflare usage failed", e), null)),
  ]);
  const rows = callsQ.results || [];
  const kv = Object.fromEntries((settingsQ.results || []).map((r) => [r.key, JSON.parse(r.value)]));

  const out = models.map(({ provider, model }) => {
    const mine = rows.filter((r) => r.provider === provider && r.model === model);
    const tok = (r) => (r.tokens_in || 0) + (r.tokens_out || 0);
    // Calls that reached the provider count towards its quota (timeouts with no answer may or may not).
    const counted = mine.filter((r) => r.status !== 0);
    const lastMin = counted.filter((r) => r.ts >= now - MIN);
    const dayStart = provider === "gemini" ? ptStart : since;
    const today = counted.filter((r) => r.ts >= dayStart);
    const lim = limitsFor(env, provider);
    const source = { rpm: "published", rpd: "published", tpm: "published", tpd: "published" };
    if (provider === "gemini") {
      const cfg = parseLimits(env.GEMINI_LIMITS);
      for (const k of Object.keys(source)) source[k] = k in cfg ? "configured" : "estimate";
    }
    if (provider === "groq") for (const k of Object.keys(parseLimits(env.GROQ_LIMITS))) source[k] = "configured";
    for (const k of ["rpm", "rpd", "tpm", "tpd"]) {
      const q = kv[`quota:${provider}/${model}:${k}`];
      if (q && q.value) { lim[k] = q.value; source[k] = "from 429"; }
    }
    const rate = kv[`rl:${provider}/${model}`] || null;
    let live = null;
    if (rate) {
      if (rate.limitRequests) { lim.rpd = rate.limitRequests; source.rpd = "live"; }
      if (rate.limitTokens) { lim.tpm = rate.limitTokens; source.tpm = "live"; }
      live = {
        at: rate.at,
        remainingRequests: rate.remainingRequests,
        remainingTokens: rate.remainingTokens,
        // Groq refills continuously; after the reset time the bucket is full again.
        requestsFullAt: rate.resetRequestsMs != null ? rate.at + rate.resetRequestsMs : null,
        tokensFullAt: rate.resetTokensMs != null ? rate.at + rate.resetTokensMs : null,
      };
    }
    const used = {
      rpm: lastMin.length,
      tpm: lastMin.reduce((a, r) => a + tok(r), 0),
      rpd: today.length,
      tpd: today.reduce((a, r) => a + tok(r), 0),
    };
    // Live headers are the provider's own count (includes calls made from anywhere with this key).
    if (live && live.remainingRequests != null && lim.rpd && (!live.requestsFullAt || live.requestsFullAt > now)) used.rpd = Math.max(used.rpd, lim.rpd - live.remainingRequests);
    const meters = ["rpm", "rpd", "tpm", "tpd"].map((k) => ({
      key: k,
      used: used[k],
      limit: lim[k] ?? null,
      pct: lim[k] ? used[k] / lim[k] : null,
      source: lim[k] ? source[k] : null,
    }));
    const limited = mine.filter((r) => r.status === 429);
    const last429 = limited.length ? Math.max(...limited.map((r) => r.ts)) : null;
    const hourly = Array(24).fill(0);
    for (const r of mine) if (r.ts >= since) hourly[Math.min(23, Math.floor((r.ts - since) / (60 * MIN)))]++;
    let worst = meters.reduce((w, m) => Math.max(w, m.pct ?? 0), 0);
    let status = level(worst);
    if (last429 && now - last429 < 15 * MIN) status = "critical";
    const resetAt = provider === "gemini" ? ptStart + DAY : null;
    return {
      provider,
      model,
      status,
      meters,
      live,
      resetAt,
      resetNote: provider === "gemini" ? "Daily quota resets at midnight US Pacific" : "Rolling window: capacity refills continuously",
      calls24h: mine.filter((r) => r.ts >= since).length,
      failed24h: mine.filter((r) => r.ts >= since && !r.ok).length,
      tokens24h: mine.filter((r) => r.ts >= since).reduce((a, r) => a + tok(r), 0),
      last429,
      lastCall: mine.length ? Math.max(...mine.map((r) => r.ts)) : null,
      hourly,
    };
  });
  return { generatedAt: now, windowStart: since, models: out, cloudflare };
}
