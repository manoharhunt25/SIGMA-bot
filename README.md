# SIGMA bot: a witty Telegram group bot

**SIGMA bot** is a funny, cheeky member of our Telegram group. It jokes back in **English, Telugu and Hindi**, with Telugu and Hindi
typed in English letters ("Em chestunnav ra?", "Bhai kya scene hai?"), and follows
whatever language mix the person used.

It runs **24/7 for free**: the code is hosted on **Cloudflare Workers**, and the jokes
come from an open AI model served by **Groq**. Nothing runs on anyone's laptop.

---

## Architecture

```mermaid
flowchart LR
    U["👥 Group member<br/>tags @YourBot<br/>or replies to it"] -->|message| TG["Telegram<br/>servers"]
    TG -->|"HTTPS webhook POST<br/>+ secret header"| W

    subgraph CF["☁️ Cloudflare Workers (free plan)"]
        W["witty-bot Worker<br/>src/index.js"]
        P["Persona prompt<br/>src/persona.js"]
        S[("Secrets<br/>TELEGRAM_BOT_TOKEN<br/>GROQ_API_KEY<br/>WEBHOOK_SECRET")]
        P -.-> W
        S -.-> W
    end

    W -->|"chat completion<br/>(persona + message)"| G["Groq API<br/>openai/gpt-oss-120b"]
    G -->|witty reply| W
    W -->|"sendMessage<br/>(reply in same topic)"| TG
    TG -->|reply appears| U
```

### What happens for one message

```mermaid
sequenceDiagram
    autonumber
    participant M as Group member
    participant T as Telegram
    participant W as Cloudflare Worker
    participant G as Groq (LLM)

    M->>T: "em chestunnav ra @YourBot"
    T->>W: POST /webhook (update JSON + secret header)
    W->>W: Check secret header (else 403)
    W-->>T: 200 "ok" (immediately)
    Note over W: The rest runs in the background (ctx.waitUntil)
    W->>W: Should I reply? (mention / reply-to-bot / DM)
    alt not for the bot
        W->>W: ignore silently
    else for the bot
        W->>W: Strip @mention, add quoted message as context
        W->>G: persona + "[Name]: message"
        G-->>W: "Haha, just chill chesthunnanu... 😎"
        W->>T: sendMessage (reply to the original, same topic)
        T->>M: Bot's reply shows up in the group
    end
```

### Components

| Piece | What it does | Where |
|---|---|---|
| **Telegram bot** | The bot's identity (@YourBot). Telegram pushes every group message to our webhook. | @BotFather |
| **Webhook** | `https://witty-bot.<your-subdomain>.workers.dev/webhook`. Telegram signs each call with a secret header, so nobody else can trigger the bot. | Cloudflare |
| **Worker** (`src/index.js`) | Decides whether to reply, builds the prompt, calls Groq, sends the reply. Stateless: it stores no messages. | Cloudflare Workers |
| **Persona** (`src/persona.js`) | The personality: witty, short, Tenglish/Hinglish, friendly teasing only. | This repo |
| **LLM** | `openai/gpt-oss-120b` on Groq's free tier (fast, handles romanized Telugu well). | Groq |
| **Secrets** | Bot token, Groq key and webhook secret, stored encrypted in Cloudflare, **never in this repo**. | `wrangler secret` |

### When does the bot reply?

| Situation | Replies? |
|---|---|
| Someone tags `@YourBot` anywhere in the message | ✅ |
| Someone replies to one of the bot's messages | ✅ |
| `/command@YourBot` | ✅ |
| Direct message (DM) to the bot | ✅ (from anyone) |
| Normal group chatter | ❌ ignored |
| Messages from other bots, photos without text | ❌ ignored |

The bot sees all group messages (privacy mode is off) but only *answers* the ones above.
It doesn't log or store message text.

---

## Repository layout

```
witty-bot/
├── src/
│   ├── index.js      # Worker: webhook, reply rules, Groq call, Telegram reply
│   └── persona.js    # The bot's personality prompt (edit this to change its humour)
├── test/
│   └── test.mjs      # Offline tests with fake Telegram + Groq
├── wrangler.toml     # Cloudflare config: bot username, model (no secrets)
├── package.json
└── README.md
```

---

## Setting it up from scratch

Everything here is on free plans. These steps are for Windows PowerShell: use `npx.cmd`,
because PowerShell may block the `npx` script.

### 1. Accounts and keys
1. **Telegram bot:** in @BotFather, `/newbot`, or use an existing bot, and copy its token.
2. **Groq:** sign up at https://console.groq.com, then go to **API Keys**, choose **Create API Key**, and copy the key.
3. **Cloudflare:** sign up at https://dash.cloudflare.com/sign-up. Under
   **Compute → Workers & Pages**, note your `*.workers.dev` subdomain. You must have one
   before you can deploy.

### 2. BotFather settings (important)
| Setting | Value | Why |
|---|---|---|
| `/setprivacy` | **Disable** | With privacy on, Telegram doesn't deliver plain @mentions in groups, only `/commands` and replies. |
| Bot Settings → Inline Mode | **Off** | If it's on, a message that *starts* with `@YourBot` turns into an inline query and can't be sent. |

After changing privacy mode, **remove the bot from the group and add it again**. Telegram only
applies the change when the bot rejoins.

### 3. Install and configure
```powershell
npm install
npx.cmd wrangler login
```
In `wrangler.toml`, set `GROQ_MODEL`. Keep your real bot username out of git: either set `BOT_USERNAME`
(without the `@`) in a local, uncommitted copy, or pass it at deploy time:
`npx.cmd wrangler deploy --var BOT_USERNAME:YourBotUsername`.

### 4. Secrets (stored in Cloudflare, never committed)
```powershell
npx.cmd wrangler secret put TELEGRAM_BOT_TOKEN
npx.cmd wrangler secret put GROQ_API_KEY
npx.cmd wrangler secret put WEBHOOK_SECRET   # any long random letters+digits
```

### 5. Deploy and connect Telegram
```powershell
npx.cmd wrangler deploy --var BOT_USERNAME:YourBotUsername
```
Then open this once in a browser (it registers the webhook with Telegram):
```
https://witty-bot.<your-subdomain>.workers.dev/setup?key=<WEBHOOK_SECRET>
```
You should see `{"ok":true,"result":true,"description":"Webhook was set"}`.

### 6. Test
Add the bot to the group and send `em chestunnav ra @YourBot`.

---

## Day-to-day operations

| Task | How |
|---|---|
| Change the humour or rules | Edit `src/persona.js`, then `npx.cmd wrangler deploy` |
| Change the AI model | List models at https://console.groq.com/docs/models, set `GROQ_MODEL` in `wrangler.toml`, deploy |
| Watch live logs | `npx.cmd wrangler tail` |
| Run tests | `npm test` |
| Rotate the bot token | BotFather `/revoke`, run `npx.cmd wrangler secret put TELEGRAM_BOT_TOKEN`, then open the `/setup` link again |
| Check webhook health | `https://api.telegram.org/bot<TOKEN>/getWebhookInfo` (watch `last_error_message`) |

**Free-tier limits:** Groq rate-limits free keys. If many people tag the bot at once, it replies
"Arey, too many jokes at once 😵" for a minute. Cloudflare's free plan allows 100,000
requests per day, far more than one group chat needs.

---

## How it was built: problems hit and fixes

| # | Problem | Cause | Fix |
|---|---|---|---|
| 1 | `wrangler deploy` failed: "register a workers.dev subdomain" | New Cloudflare accounts need a subdomain, and `witty-bot` was already taken | Used the account's own `*.workers.dev` subdomain |
| 2 | `npx` blocked in PowerShell | Windows execution policy blocks `npx.ps1` | Use `npx.cmd` (no system settings changed) |
| 3 | `/setup` returned 403 | Secrets piped in from PowerShell picked up a trailing line break | Worker now `.trim()`s all secrets (`cleanEnv`) |
| 4 | Bot would never have replied | The default model `llama-3.3-70b-versatile` had been retired on Groq | Tested current models and switched to `openai/gpt-oss-120b` (better romanized Telugu) |
| 5 | Telegram returned `401 Unauthorized` | The bot token had been revoked in BotFather | New token saved with `wrangler secret put`, webhook re-registered |
| 6 | Bot answered `/command1` but ignored @mentions | Privacy mode on: Telegram didn't deliver plain mentions | `/setprivacy` → Disable, then removed and re-added the bot |
| 7 | Couldn't send a message starting with `@YourBot` | Inline mode treats it as an inline query | Put the tag later in the message, or turn Inline Mode off |
| 8 | Replies landed outside the topic | The group uses forum topics | Worker passes `message_thread_id` for topic messages |

---

## Security notes

- **No secrets in git.** The token and keys live only in Cloudflare (`wrangler secret`).
  `.gitignore` excludes `*.local.txt`, `.dev.vars`, `.env` and `node_modules`.
- Webhook calls without Telegram's secret header are rejected with `403`.
- If a token or key is ever pasted somewhere public, rotate it right away (BotFather `/revoke`,
  and delete and recreate the key in the Groq console).
- The persona forbids jokes about religion, caste, region, looks, gender or family, as well as slurs and sexual content.
