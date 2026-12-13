// AI providers. Tries Gemini first (if a key is set), then falls back to Groq.
// Both are free tiers with daily/minute limits; the fallback keeps the bot replying
// when one of them is rate-limited or down.

const PROVIDERS = {
  gemini: {
    url: "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
    key: (env) => env.GEMINI_API_KEY,
    model: (env) => env.GEMINI_MODEL || "gemini-flash-lite-latest",
    extra: () => ({}),
  },
  groq: {
    url: "https://api.groq.com/openai/v1/chat/completions",
    key: (env) => env.GROQ_API_KEY,
    model: (env) => env.GROQ_MODEL || "openai/gpt-oss-120b",
    // Reasoning models spend some tokens thinking before the reply.
    extra: (model) => ({
      ...(model.startsWith("openai/gpt-oss") ? { reasoning_effort: "low" } : {}),
      ...(model.startsWith("qwen/") ? { reasoning_format: "hidden" } : {}),
    }),
  },
};

export const ORDER = ["gemini", "groq"];

// Calls one provider. Returns { text } on success or { error, status } on failure.
export async function callProvider(name, env, messages) {
  const p = PROVIDERS[name];
  const key = p.key(env);
  if (!key) return { error: "no key", status: 0 };
  const model = p.model(env);
  try {
    const res = await fetch(p.url, {
      method: "POST",
      headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
      body: JSON.stringify({ model, messages, temperature: 0.9, max_tokens: 800, ...p.extra(model) }),
    });
    if (!res.ok) return { error: (await res.text()).slice(0, 300), status: res.status };
    const data = await res.json();
    const text = data.choices?.[0]?.message?.content?.trim();
    return text ? { text, model } : { error: "empty reply", status: res.status };
  } catch (e) {
    return { error: String(e), status: 0 };
  }
}

// Tries each provider in order; returns the first good reply.
export async function askLLM(env, messages) {
  let rateLimited = false;
  for (const name of ORDER) {
    const r = await callProvider(name, env, messages);
    if (r.text) {
      console.log(JSON.stringify({ answeredBy: name, model: r.model }));
      return r.text;
    }
    if (r.status !== 0) console.error(`${name} failed`, r.status, r.error);
    if (r.status === 429) rateLimited = true;
  }
  return rateLimited ? "Arey, too many jokes at once 😵 Give me a minute, I'll be back." : null;
}
