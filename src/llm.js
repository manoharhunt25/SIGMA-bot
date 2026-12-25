// AI providers. Tries Groq first, then falls back to Gemini (each only if its key is set).
// Both are free tiers with daily/minute limits; the fallback keeps the bot replying
// when one of them is rate-limited, slow or down.
//
// Every call has a timeout: Cloudflare stops background work ~30 s after Telegram's
// webhook is answered, so a slow model must never eat the whole budget.
import { readRateHeaders, readQuotaError } from "./usage.js";

export const TIMEOUT_MS = 9000;
// When a backup model is still left to try, give up on a slow one sooner so the reply isn't stuck.
export const FAILOVER_TIMEOUT_MS = 5500;

export const PROVIDERS = {
  gemini: {
    url: "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
    key: (env) => env.GEMINI_API_KEY,
    // Comma-separated list: tried in order (e.g. a smarter model first, then a faster one).
    models: (env) => (env.GEMINI_MODEL || "gemini-flash-lite-latest").split(",").map((m) => m.trim()).filter(Boolean),
    extra: () => ({}),
  },
  groq: {
    url: "https://api.groq.com/openai/v1/chat/completions",
    key: (env) => env.GROQ_API_KEY,
    models: (env) => [env.GROQ_MODEL || "openai/gpt-oss-120b"],
    // Reasoning models spend some tokens thinking before the reply.
    extra: (model) => ({
      ...(model.startsWith("openai/gpt-oss") ? { reasoning_effort: "low" } : {}),
      ...(model.startsWith("qwen/") ? { reasoning_format: "hidden" } : {}),
    }),
  },
};

// Groq first: it answered in ~0.4 s vs Gemini's ~1.5 s (Dec 2026). Gemini takes over when Groq hits its limits.
export const ORDER = ["groq", "gemini"];
// Optional override: AI_ORDER = "gemini,groq" (wrangler var) to flip it back.
export function order(env = {}) {
  const custom = String(env.AI_ORDER || "").split(",").map((s) => s.trim()).filter((s) => PROVIDERS[s]);
  return custom.length ? custom : ORDER;
}

// Calls one provider. Returns { text } on success or { error, status } on failure (status 0 = no
// HTTP answer, e.g. timeout). Also returns usage info for the quota widget: tokensIn/tokensOut,
// rate (live rate-limit headers, Groq) and quota (the limit named in a 429, Gemini).
export async function callProvider(name, env, messages, model = PROVIDERS[name].models(env)[0], timeoutMs = TIMEOUT_MS) {
  const p = PROVIDERS[name];
  const key = p.key(env);
  // "model@effort" (e.g. gemini-3.5-flash@none) sets how long a thinking model may think: none/low/medium/high.
  const [modelId, effort] = String(model).split("@");
  if (!key) return { error: "no key", status: 0 };
  try {
    const res = await fetch(p.url, {
      method: "POST",
      headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
      body: JSON.stringify({ model: modelId, messages, temperature: 0.9, max_tokens: env.LLM_MAX_TOKENS || 800, ...p.extra(modelId), ...(effort ? { reasoning_effort: effort } : {}) }),
      signal: AbortSignal.timeout(Number(env.LLM_TIMEOUT_MS) || timeoutMs),
    });
    const rate = readRateHeaders(res.headers);
    if (!res.ok) {
      const body = await res.text();
      return { error: body.slice(0, 300), status: res.status, rate, quota: res.status === 429 ? readQuotaError(body) : null };
    }
    const data = await res.json();
    const text = data.choices?.[0]?.message?.content?.trim();
    const usage = { tokensIn: data.usage?.prompt_tokens ?? null, tokensOut: data.usage?.completion_tokens ?? null, rate };
    return text ? { text, model, status: res.status, ...usage } : { error: "empty reply", status: res.status, ...usage };
  } catch (e) {
    return { error: e?.name === "TimeoutError" ? "timeout" : String(e), status: 0 };
  }
}

// Tries each provider in order; returns the first good reply.
// Pass a `stats` object to get timing back: { provider, model, llmMs, attempts: [{ model, status, ms, error }],
// calls: [...] (every call made, for quota tracking) }.
export async function askLLM(env, messages, stats = {}) {
  let rateLimited = false;
  const started = Date.now();
  stats.attempts = [];
  stats.calls = [];
  const plan = order(env).filter((n) => PROVIDERS[n].key(env)).flatMap((name) => PROVIDERS[name].models(env).map((model) => [name, model]));
  for (const [i, [name, model]] of plan.entries()) {
    {
      const t = Date.now();
      const r = await callProvider(name, env, messages, model, i < plan.length - 1 ? FAILOVER_TIMEOUT_MS : TIMEOUT_MS);
      const ms = Date.now() - t;
      stats.calls.push(usageRow(name, model, r, ms));
      if (r.text) {
        Object.assign(stats, { provider: name, model, llmMs: Date.now() - started });
        console.log(JSON.stringify({ answeredBy: name, model, ms }));
        return r.text;
      }
      stats.attempts.push({ model, status: r.status, ms, error: String(r.error).slice(0, 120) });
      console.error(`${name}/${model} failed`, r.status, r.error);
      if (r.status === 429) rateLimited = true;
    }
  }
  stats.llmMs = Date.now() - started;
  return rateLimited ? "Arey, too many jokes at once 😵 Give me a minute, I'll be back." : null;
}

export function usageRow(provider, model, r, ms) {
  return { ts: Date.now(), provider, model, ok: !!r.text, status: r.status ?? 0, ms, tokensIn: r.tokensIn ?? null, tokensOut: r.tokensOut ?? null, rate: r.rate || null, quota: r.quota || null };
}
