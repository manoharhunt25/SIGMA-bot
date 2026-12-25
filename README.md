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
        P["Persona + meme bank + examples<br/>src/persona.js, src/examples.js"]
        S[("Secrets<br/>TELEGRAM_BOT_TOKEN<br/>GROQ_API_KEY<br/>WEBHOOK_SECRET")]
        D[("D1 chat memory<br/>last 150 msgs per chat/topic")]
        P -.-> W
        S -.-> W
        W <-->|"save every msg /<br/>read last 25"| D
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
    participant D as D1 memory
    participant G as Groq (LLM)

    M->>T: "em chestunnav ra @YourBot"
    T->>W: POST /webhook (update JSON + secret header)
    W->>W: Check secret header (else 403)
    W-->>T: 200 "ok" (immediately)
    Note over W: The rest runs in the background (ctx.waitUntil)
    W->>W: Should I reply? (mention / reply-to-bot / DM)
    alt not for the bot
        W->>D: save message (keep last 150)
    else for the bot
        W->>D: read last 50 messages of this chat/topic
        W->>D: save this message
        W->>G: persona + meme bank + examples + recent chat + message
        G-->>W: reply that fits the conversation
        W->>T: sendMessage (reply to the original, same topic)
        W->>D: save the bot's own reply
        T->>M: Bot's reply shows up in the group
    end
```

### Components

| Piece | What it does | Where |
|---|---|---|
| **Telegram bot** | The bot's identity (@YourBot). Telegram pushes every group message to our webhook. | @BotFather |
| **Webhook** | `https://witty-bot.<your-subdomain>.workers.dev/webhook`. Telegram signs each call with a secret header, so nobody else can trigger the bot. | Cloudflare |
| **Worker** (`src/index.js`) | Decides whether to reply, builds the prompt, calls Groq, sends the reply. Stateless: it stores no messages. | Cloudflare Workers |
| **Persona** (`src/persona.js`) | The personality and rules: read the context first, witty, short, Tenglish/Hinglish, friendly teasing only. | This repo |
| **Meme bank + examples** (`src/examples.js`) | TFI/Hindi dialogues and meme templates, plus example "perfect replies" that teach the bot its style. **Edit this file to teach it your group's humour.** | This repo |
| **Chat memory** (`src/memory.js`) | Saves every group text message in Cloudflare D1 and keeps only the last 150 per chat/topic. The last 50 are sent to the AI, so it knows what the group is talking about. | Cloudflare D1 (free) |
| **LLM** (`src/llm.js`) | A free fallback chain: **Gemini Flash** (funniest, ~6–8 s) → **Gemini Flash-Lite** (~1 s, used when Flash hits its free daily limit) → `openai/gpt-oss-120b` on **Groq**. Shows "typing…" in the chat while it thinks. | Google AI Studio + Groq |
| **Members** (`src/members.js`, `src/commands.js`) | Nicknames and birthdays that members set with `/nick` and `/birthday`. The bot calls people by their nicknames. | Cloudflare D1 (free) |
| **Who's who** (`src/people.js`) | Links each person's Telegram name, @username and nickname, so the bot doesn't treat them as different people or confuse a member with another bot. | Cloudflare D1 (free) |
| **Message modes** (`src/modes.js`) | Support, roast at the bot, roast request, question, sad or banter. The AI picks one from the context on a hidden first line; the code removes it before sending. | This repo |
| **Repeat guard** (`src/repeat.js`) | Tells the AI which words it has overused, and asks once more if a reply recycles an old joke. | This repo |
| **Greetings** (`src/greetings.js`) | Birthday wishes every day at **00:00 IST** (Cloudflare cron trigger, free) and a welcome for new members. Both written fresh by the AI. | Cloudflare Workers |
| **Health dashboard** (`src/health.js`, `src/dashboard.js`, `src/events.js`, `src/alerts.js`) | `https://<your-subdomain>.workers.dev/dashboard`: bot status, Telegram queue, reply times, failures, AI model checks. Every reply is timed in `bot_events` (no message text). | Cloudflare Workers + D1 |
| **Secrets** | Bot token, Groq key, Gemini key, webhook secret, dashboard key, stored encrypted in Cloudflare, **never in this repo**. | `wrangler secret` |

### When does the bot reply?

| Situation | Replies? |
|---|---|
| Someone tags `@YourBot` anywhere in the message | ✅ |
| Someone replies to one of the bot's messages | ✅ |
| `/command@YourBot` | ✅ |
| Direct message (DM) to the bot | ✅ (from anyone) |
| Normal group chatter | ❌ ignored |
| Messages from other bots, photos without text | ❌ ignored |
| Someone joins the group | 👋 welcome message |
| Midnight IST on someone's saved birthday | 🎂 birthday wish in the group |
| A festival or holiday starts | 🎉 one wish per group: Indian festivals at 00:00 IST, Christmas at 00:00 US Central, New Year at midnight in both, other US holidays at 9 AM Central |

### Commands

| Command | What it does |
|---|---|
| `/nick Bunny` | Set your nickname. The bot calls you by it. |
| `/birthday 25-12` | Set your birthday (day-month, no year). You get a wish at midnight IST. |
| `/birthdays` | Show upcoming birthdays. |
| `/remind 8pm call home` | Reminder at that time. Also in plain words: "@bot remind me in 20 min to…", "repu 9am … gurthu cheyyi". Works in DMs too. |
| `/reminders`, `/unremind 1` | List waiting reminders, cancel one. |
| `/timezone IST` | Your time zone for reminders (default: US Central, `DEFAULT_TZ` var). Confirmations show Central and IST. |
| `/catchup` | Summary of what you missed. Also "@bot em miss ayya?" |
| `/poll Dinner? Biryani, Pizza` | Creates a Telegram poll. |
| `/festivals` | The next festivals and holidays it will wish for. |
| `/learn Friday ante biryani day` | Teach it a fact; it knows it right away. Also: reply to a message with `/learn`, "@bot remember that …", "@bot gurthu pettuko …". `/learn` alone studies the recent chat now (once per 5 minutes). |
| `/vibe` | Everything the bot has learned about the group. |
| `/unlearn <words>` | Delete a wrong note (your own, or any as an admin). |
| `/forgetme` | Delete everything saved about you (nickname, birthday, notes, stored messages) and stop learning about you. `/learnme` turns it back on. |
| Admin: reply to someone with `/nick X` or `/birthday DD-MM` | Set it for that person. Only group admins can do this. |

The bot sees all group messages (privacy mode is off) but only *answers* the ones above.

**Chat memory and privacy:** to understand context, the bot stores the **last 150 text messages per
chat/topic** (name, text, who replied to whom) in Cloudflare D1. Older messages are deleted
automatically on every new message. DMs aren't stored. Let the group know the bot keeps this
short memory. To wipe it:
`npx.cmd wrangler d1 execute witty-bot-db --remote --command "DELETE FROM messages"`

**Names:** the bot also stores each member's Telegram name and @username per group, to know who is who.

**Nicknames and birthdays:** only what members choose to set. Birthdays are stored as day and month only.
Anyone can delete their own details with `/forgetme`.

**Old chat memory** (`src/oldchat.js`): the bot can look up real moments from the group's old chat when a message matches one, or when someone
asks ("remember that trip?"). Fill it with `node tools/import-memory.mjs "path\to\result.json"` (`--check` first shows what would be stored; run
it again to continue where it stopped). Private-looking lines are removed on your computer before the upload. The search runs inside D1 (full-text
index), so it costs no extra AI calls. `/forgetme` hides a person's old messages at once and deletes them over the next day or so. To delete
everything: `npx.cmd wrangler d1 execute witty-bot-db --remote --command "DELETE FROM old_chat"`. Ask your group before you use this.

**Feedback loop** (`src/loop.js`): the bot scores its own replies from the group's answers ("🤣", "same joke malli") and emoji reactions
(Telegram sends reactions only if the bot is a **group admin**; it needs no admin rights switched on). After every 8 rated replies it compares hits
and flops and rewrites up to 6 short lessons that go into its prompt. If the next replies score clearly worse, it goes back to the lessons before.
Every night (00:00 IST) it also studies the day's chat and reviews its own replies, so it improves even when nobody reacts.
Lessons can't touch the rules: a filter drops anything about swearing, more roasting or people. `/vibe` shows them, `/unlearn` deletes them.
It stores its last 300 replies with the message each one answered.

**Old chat:** Telegram doesn't give bots old messages, but you can teach them from an export: Telegram Desktop, open the group,
⋮, Export chat history, format JSON, no media. Then `node tools/import-chat.mjs "path\to\result.json"` shows what it would learn, and
`node tools/import-chat.mjs --save` saves it. A chat over 60,000 messages is sampled: the newest half, plus the liveliest stretches of every period. The old messages go through your AI provider in parts; only the notes are stored.
People who used `/forgetme` are left out. Tell the group before you do this.

**Learning:** after every 40 new messages the bot sends the new chat to its AI provider once and rewrites a short set of notes
(how the group talks, running jokes, light facts about members, its own opinions). The notes shape its replies.
It is told never to note health, money, religion, politics, relationships or contact details, and a code filter drops
notes with those words, links, emails or long numbers. A word filter can miss things, so `/vibe` shows every note to everyone. Tell the group about it.

---

## Repository layout

```
witty-bot/
├── src/
│   ├── index.js      # Worker: webhook, reply rules, prompt building, daily cron entry
│   ├── llm.js        # AI chain: Gemini Flash → Flash-Lite → Groq
│   ├── memory.js     # Chat memory in Cloudflare D1 (save + read recent messages)
│   ├── members.js    # Nicknames + birthdays storage, date helpers (IST)
│   ├── commands.js   # /nick /birthday /birthdays /forgetme
│   ├── greetings.js  # Midnight birthday wishes + new-member welcomes
│   ├── telegram.js   # Telegram API helper + the "/" command menu
│   ├── festivals.js  # ✏️ Festival dates + wishes (moon-based dates listed to 2028: add new years)
│   ├── reminders.js  # /remind: understands times in English and Telugu, sends when due
│   ├── catchup.js    # /catchup summaries
│   ├── identity.js   # ✏️ Who the bot is: character, likes, daily mood
│   ├── learn.js      # Learns the group's style, jokes and people
│   ├── loop.js       # Feedback loop: scores replies, writes lessons, rolls back bad ones
│   ├── oldchat.js    # Searchable memory of the old group chat
│   ├── meter.js      # Counts Cloudflare usage and messages read, for the dashboard
│   ├── import.js     # Learns from an exported old chat (used by tools/import-chat.mjs)
│   ├── time.js       # Time zone helpers
│   ├── events.js     # Timing record of every reply (for the dashboard)
│   ├── health.js     # /api/health checks and statistics
│   ├── dashboard.js  # HUNT's BOTS dashboard page (Material Design 3)
│   ├── alerts.js     # Telegram alerts when health changes (cron every 10 min)
│   ├── persona.js    # The bot's personality rules
│   └── examples.js   # ✏️ Meme bank + example replies (edit this to teach it your humour)
├── migrations/
│   ├── 0001_chat_memory.sql  # D1 table for chat memory
│   ├── 0002_members.sql      # D1 table for nicknames + birthdays
│   ├── 0003_bot_events.sql   # D1 table for reply timings (dashboard)
│   ├── 0004_settings.sql     # D1 key/value table (alert state)
│   ├── 0008_festivals.sql    # Which wishes were sent
│   ├── 0009_reminders_notes.sql  # Reminders + learned notes
│   ├── 0010_feedback_loop.sql    # Reply scores + lessons
│   ├── 0011_usage_daily.sql      # Daily Cloudflare usage + message counts
│   └── 0012_old_chat.sql         # Searchable old chat
├── docs/
│   └── DASHBOARD.md  # HUNT's BOTS dashboard guide
├── test/
│   └── test.mjs      # Offline tests: fake Telegram + AI, real SQLite with the migrations
├── wrangler.toml     # Cloudflare config: models, D1 binding, midnight cron (no secrets)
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

### 4. Chat memory database (free)
```powershell
npx.cmd wrangler d1 create witty-bot-db
```
Copy the printed `database_id` into the `[[d1_databases]]` block in `wrangler.toml`, then run:
```powershell
npx.cmd wrangler d1 migrations apply witty-bot-db --remote
```

### 5. Secrets (stored in Cloudflare, never committed)
```powershell
npx.cmd wrangler secret put TELEGRAM_BOT_TOKEN
npx.cmd wrangler secret put GROQ_API_KEY
npx.cmd wrangler secret put GEMINI_API_KEY   # optional: free key from aistudio.google.com
npx.cmd wrangler secret put WEBHOOK_SECRET   # any long random letters+digits
```

### 6. Deploy and connect Telegram
```powershell
npx.cmd wrangler deploy --var BOT_USERNAME:YourBotUsername
```
Then open this once in a browser (it registers the webhook and the "/" command menu with Telegram):
```
https://witty-bot.<your-subdomain>.workers.dev/setup?key=<WEBHOOK_SECRET>
```
You should see `"Webhook was set"` and `"commandsMenu":true`.

### 7. Test
Add the bot to the group and send `em chestunnav ra @YourBot`.

---

## Health dashboard: HUNT's BOTS

📘 **Full guide:** [docs/DASHBOARD.md](docs/DASHBOARD.md) (KPIs, severity model, alerting, runbook, security, configuration).

Open `https://<your-subdomain>.workers.dev/dashboard` and enter your dashboard key (saved in that browser).

1. Set the key once: `npx.cmd wrangler secret put DASHBOARD_KEY` (any long random string). Without it, the webhook secret works as the key.
2. Optional: watch other bots too: `npx.cmd wrangler secret put MONITOR_BOT_TOKENS` (comma-separated bot tokens).
3. The page shows: overall status with reasons, replies sent / failed / **cut off**, median and slowest reply time,
   Telegram delivery delay, each bot's webhook queue and last error, which AI model answered, database and birthday-job status.
4. **Run live probe** sends a one-word prompt to every model in the chain and shows its time (uses a tiny bit of free quota).
5. **AI quota & usage** (live, every 15 s): requests and tokens per minute/day for each model against its free-tier limit. Groq's limits come live from its response headers; Gemini's are estimates (override with the `GEMINI_LIMITS` var, e.g. `rpm=15,rpd=500,tpm=250000`) and are corrected automatically when a 429 names the real limit.
6. **Uptime:** every 10-min health check is saved, so outages (and the alerts they caused) stay visible after they clear.
7. Also: 7-day availability, daily volume trend, engagement heatmap (IST), community stats, incident log, CSV export, light/dark theme.
8. Optional Telegram alerts: `npx.cmd wrangler secret put ALERT_CHAT_ID` (your Telegram user id). Checked every 10 min; you get a DM only when health changes.

"Cut off" means Cloudflare stopped the work before the reply was sent. Cloudflare allows ~30 s of background work after
the webhook is answered, so every AI call has a 9 s limit (`LLM_TIMEOUT_MS`) and falls back to the next model.

## Day-to-day operations

| Task | How |
|---|---|
| Teach it new jokes or memes | Add to `EXAMPLES` / `MEME_BANK` in `src/examples.js`, then deploy (see step 6) |
| Change the rules | Edit `src/persona.js`, then deploy (see step 6) |
| Change who the bot is | Edit `src/identity.js` (name: `BOT_NAME` var), then deploy |
| Add festival dates for 2029+ | Add them to `INDIAN` in `src/festivals.js`, then deploy |
| Wipe chat memory | `npx.cmd wrangler d1 execute witty-bot-db --remote --command "DELETE FROM messages"` |
| Add or replace the Gemini key | Create a key at https://aistudio.google.com, then `npx.cmd wrangler secret put GEMINI_API_KEY` |
| Change the AI model | List models at https://console.groq.com/docs/models, set `GEMINI_MODEL` / `GROQ_MODEL` in `wrangler.toml`, deploy |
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
| 9 | Replies arrived late or never (looked like 30–40 min delays) | Gemini Flash free tier took 60–110 s; Cloudflare stops background work ~30 s after the webhook answers, so the reply was dropped and only a later message got answered | Flash-Lite first (~1 s), 9 s timeout per AI call with fallback, parallel steps, and a dashboard that shows cut-off replies |

---

## Security notes

- **No secrets in git.** The token and keys live only in Cloudflare (`wrangler secret`).
  `.gitignore` excludes `*.local.txt`, `.dev.vars`, `.env` and `node_modules`.
- Webhook calls without Telegram's secret header are rejected with `403`.
- If a token or key is ever pasted somewhere public, rotate it right away (BotFather `/revoke`,
  and delete and recreate the key in the Groq console).
- The persona forbids jokes about religion, caste, region, looks, gender or family, as well as slurs and sexual content.

---

## Changelog

| Date | Change |
|---|---|
| 2026-11-21 | First version: witty replies on mention/reply, English/Telugu/Hindi, Cloudflare + Groq |
| 2026-12-13 | **Context + humour upgrade:** chat memory in D1 (last 40 messages per chat/topic, 25 sent as context), bot remembers its own replies, topics kept separate, TFI/Hindi meme bank, few-shot example replies, stronger "understand the context first" rules |
| 2026-12-13 | **Gemini + fallback:** Gemini free tier tried first, Groq used automatically when Gemini hits its limit |
| 2026-12-13 | **Model chain:** Gemini Flash → Flash-Lite → Groq (Gemini tested best for romanized Telugu), plus a "typing…" indicator |
| 2026-12-13 | **Nicknames + birthdays:** `/nick`, `/birthday`, `/birthdays`, `/forgetme` (admins can set them for others), nicknames used in replies, AI-written birthday wishes at 00:00 IST via cron, new-member welcomes, commands in the `/` menu. Tests now run on real SQLite. |
| 2026-12-14 | **Latency fix + health dashboard:** Gemini Flash (free tier) took 60–110 s, past Cloudflare's ~30 s background limit, so replies were silently dropped. Now Flash-Lite first (~1 s), 9 s timeout per AI call with fallback to Groq, context reads/typing/saving run in parallel. New `/dashboard` with reply timings, failures and bot checks. |
| 2026-12-15 | **AI quota + uptime:** live per-model quota widget (RPM/RPD/TPM/TPD, Groq limits read from its headers, Gemini limit learned from 429s), every health check stored with an uptime timeline and outage history (alerts used to leave no trace on the dashboard), Telegram checks retried once before declaring an outage, Workers Logs enabled. |
| 2026-12-14 | **HUNT's BOTS dashboard v2:** Material Design 3 redesign, 7-day availability, volume trend, engagement heatmap, community insights, incident log, CSV export, light/dark + live controls, Telegram alerts on health change. Full guide in `docs/DASHBOARD.md`. |
| 2026-12-24 | **Christmas upgrade:** festival and holiday wishes, reminders, catch-up summaries, polls, the bot's own identity and daily mood, and learning from the group with `/vibe`, `/unlearn` and `/forgetme` controls. |
| 2026-12-25 | **Feedback loop:** the bot learns from which replies get laughs, with automatic rollback. Old chat import from a Telegram export. |
| 2026-12-25 | **Dashboard:** Cloudflare usage against the free limits, and a counter of messages read (live + imported). `/learn` and a nightly self-review. |
| 2026-12-25 | **Old chat memory:** the bot can look up real moments from years of old messages. |
