# HUNT's BOTS — Bot Health & Operations Center

**Document type:** Product and operations guide
**Applies to:** SIGMA bot (Cloudflare Workers deployment) and any additional Telegram bots registered for monitoring
**Audience:** Bot owner, administrators, contributors
**Status:** Production

---

## 1. Executive summary

HUNT's BOTS is a single-pane-of-glass operations console that provides real-time visibility into the health,
performance and reliability of the Telegram bot estate. It consolidates connectivity checks, service-level
indicators, AI-provider utilisation, community engagement and incident history into one secure, zero-cost web view,
backed by proactive Telegram alerting.

The console was introduced after a root-cause analysis showed that a third-party AI dependency (Gemini Flash, free
tier) was responding in 60–110 seconds, exceeding the hosting platform's ~30-second execution window. Replies were
being **silently dropped**, which users perceived as 30–40-minute delays. The remediation (faster primary model,
strict per-call timeouts, automatic failover, parallel execution) restored median response times to ~2 seconds.
HUNT's BOTS exists so that this class of degradation is **detected in minutes, not reported by users hours later.**

| Outcome | Before | After |
|---|---|---|
| Mean time to detect (MTTD) a reply failure | Hours (user complaints) | ≤ 10 minutes (automated alert) |
| Median response time | 16–28 s, frequent drops | ~2 s |
| Visibility into dropped replies | None | Every interaction tracked as Delivered / Failed / Cut off |
| Operating cost | — | $0 (Cloudflare free tier) |

---

## 2. Scope and capabilities

| Capability | Business value |
|---|---|
| **Unified health status** with severity classification | Instant, at-a-glance answer to "is the service healthy?" |
| **Service-level indicators (SLIs)** — availability, success rate, latency percentiles | Objective, quantitative measure of user experience |
| **Performance analytics** — per-interaction latency and 7-day volume trend | Identifies regressions, capacity patterns and failure clusters |
| **Engagement heatmap** (weekday × hour, IST) | Reveals peak demand windows to inform maintenance scheduling |
| **Bot fleet monitoring** — webhook queue depth, delivery errors | Early warning of Telegram-side delivery backlogs |
| **AI engine observability** — failover chain, utilisation share, live probes | Quantifies vendor dependency and validates failover readiness |
| **Community insights** — profiles, nicknames, birthdays, memory footprint | Tracks adoption of engagement features |
| **Platform services** — database latency, scheduler status, alerting state | Confirms supporting infrastructure is operational |
| **Incident log & activity ledger** with CSV export | Audit trail for post-incident review and reporting |
| **Proactive Telegram alerting** with de-duplication and recovery notices | Reduces time-to-detect without alert fatigue |
| **AI quota & usage** — live consumption per model against RPM / RPD / TPM / TPD limits | Prevents silent service loss from exhausted free-tier quotas; supports capacity planning |
| **Cloudflare usage** — runs, database reads/writes and size against the Workers Free limits | Shows how far the bot is from a hard stop |
| **Messages processed** — live, imported and per day | Shows how much of the group's chat the bot has read |
| **Uptime timeline & outage history** — every 10-minute health check retained for 7 days | Outages remain auditable after recovery; supports SLA reporting |

---

## 3. Solution architecture

```mermaid
flowchart LR
    U[Group members] -->|messages| TG[Telegram]
    TG -->|webhook| W[Cloudflare Worker]
    W -->|reply| TG
    W <-->|timed calls + failover| AI[Gemini Flash-Lite → Groq]
    W -->|interaction telemetry| D1[(Cloudflare D1<br/>bot_events)]
    CRON[Cron: every 10 min] --> W
    W -->|status change| ALERT[Owner's Telegram DM]
    O[Owner browser] -->|/dashboard| W
    O -->|/api/health + key| W
    W -->|getMe / getWebhookInfo| TG
```

| Component | Responsibility | Source |
|---|---|---|
| Telemetry recorder | Writes one record per interaction at start, finalises it with outcome and timings | `src/events.js` |
| Health engine | Aggregates telemetry, runs live checks, classifies severity | `src/health.js` |
| Presentation layer | Material Design 3 single-page console, light/dark themes | `src/dashboard.js` |
| Alerting service | Evaluates health every 10 minutes, notifies on state change | `src/alerts.js` |
| Quota tracker | Logs every AI call with token counts, captures provider rate-limit headers and 429 quota details | `src/usage.js` |
| Data stores | `bot_events` (telemetry), `settings` (alert state, quota snapshots), `ai_calls` (AI usage, 3 days), `health_checks` (scheduled checks, 8 days) | `migrations/0003`–`0005` |

**Design principles:** zero additional infrastructure, zero cost, no message content retained, stateless page
(all data fetched on demand through an authenticated API).

---

## 4. Access and security

| Control | Implementation |
|---|---|
| Authentication | Shared secret (`DASHBOARD_KEY`) sent as a Bearer token; requests without it receive HTTP 403 |
| Credential storage | Server side: encrypted Cloudflare secret. Client side: browser `localStorage`, removable via **Sign out** |
| Page exposure | The HTML shell contains no data; all metrics require an authenticated API call |
| Search engines | `noindex` directive on the page |
| Secret hygiene | Bot tokens and API keys are never returned by the API; the key file is git-ignored |
| Least privilege | The monitoring API is read-only except **Send test alert**, which messages only the configured owner chat |

**Accessing the console**

1. Navigate to `https://<your-subdomain>.workers.dev/dashboard`.
2. Enter the dashboard key and select **Sign in**. The browser retains it for subsequent visits.

**Rotating the key** (recommended quarterly or after any suspected disclosure)

```powershell
npx.cmd wrangler secret put DASHBOARD_KEY
```

---

## 5. Console anatomy

### 5.1 Status banner
Displays the consolidated service state and up to four active findings, together with **7-day service availability**
and total interaction volume.

### 5.2 Key performance indicators (rolling 24 hours)

| KPI | Definition | Target |
|---|---|---|
| Replies delivered | Delivered interactions ÷ total interactions | — |
| Success rate | Delivered ÷ (Delivered + Failed + Cut off) | ≥ 99% |
| Median response time (p50) | Telegram receipt → reply delivered, middle value | ≤ 3 s |
| 95th percentile response (p95) | 95% of replies complete within this time | ≤ 8 s |
| Incidents | Failed + Cut-off interactions | 0 |
| Telegram delivery (p95) | Message timestamp → webhook receipt | ≤ 2 s |

### 5.3 Performance
- **Latency view:** one bar per interaction (24 h or 7 d). Failed interactions are marked ✕, cut-off interactions ▲.
- **Volume view:** daily stacked totals of Delivered / Failed / Cut off for the last 7 IST days.
Hover any mark for the full timing breakdown.

### 5.3b Cloudflare usage and messages processed
Counted by the bot itself (`src/meter.js`, table `usage_daily`), so no Cloudflare API key is needed. Every database answer
reports the rows it read and wrote; each run saves its totals in one write. Days are UTC because the free limits reset at
00:00 UTC. It counts this bot only: other apps in the account, and queries from the Cloudflare website or Wrangler, are not
included. Processor time is not shown, because a Worker can't measure its own.

### 5.3a AI quota & usage
One panel per model in the failover chain, refreshed **every 15 seconds** while **Live** is on (lightweight
`/api/usage` endpoint):

| Meter | Meaning |
|---|---|
| Requests / min | AI calls in the last 60 seconds vs. the per-minute limit |
| Requests today | Calls since the quota day began vs. the daily limit |
| Tokens / min | Prompt + completion tokens in the last 60 seconds vs. the per-minute limit |
| Tokens today | Tokens since the quota day began vs. the daily limit (where one exists) |

Each meter states **where its limit comes from**, because providers expose quotas differently:

| Source label | Provider | How the limit is known |
|---|---|---|
| Live from provider headers | Groq | Read from `x-ratelimit-*` headers on every response; authoritative for your account |
| Learned from a rate-limit error | Gemini | A 429 response names the exact quota hit; the console adopts that value |
| Estimated limit | Gemini | Google does not publish fixed free-tier quotas; community-reported defaults are used until a 429 corrects them |
| Published free-tier limit | Groq | Documented values for limits not present in headers |
| Limit you configured | Any | Overridden with `GEMINI_LIMITS` / `GROQ_LIMITS` |

Quota day: Gemini resets at **midnight US Pacific**; Groq refills on a **rolling window**. Meter colour escalates at
70 % (amber), 90 % (orange) and 100 % or a 429 in the last 15 minutes (red). A 24-hour calls-per-hour sparkline
shows demand shape.

### 5.3b Uptime
Every scheduled health check (every 10 minutes) is stored, producing a 24-hour / 7-day status timeline, uptime
percentages and an outage count. Contiguous checks at **Needs attention** or **Outage** are merged into outage periods,
which also appear in the incident log with duration, cause and whether a Telegram alert was sent. This closes the
gap where a transient problem (for example, Telegram being unable to reach the webhook) triggered an alert but left no
trace once it cleared.

### 5.4 Bot fleet
Per-bot connectivity (Telegram `getMe`), delivery mode (webhook or polling), queue depth and the most recent
Telegram delivery error.

### 5.5 AI engine
The configured failover chain, share of replies served by each model, failover count, and **Run live probe**, which
sends a one-word prompt to every model and reports latency or the failure reason (rate limited, timed out, error).
*Each probe consumes a negligible amount of free-tier quota.*

### 5.6 Community
Member profiles, nicknames set, birthdays on file, messages held in conversational memory, and the next upcoming
birthday.

### 5.7 Engagement heatmap
Interaction density by weekday and hour (IST) over the last 7 days. Darker/brighter cells indicate higher demand;
use quiet windows for deployments and maintenance.

### 5.8 Platform services
Database availability and query latency, birthday scheduler last run, and alerting status
(**Armed**, **Alerting** or **Disabled**), with **Send test alert**.

### 5.9 Incident log and activity ledger
The incident log lists failed and interrupted interactions for the last 7 days with the recorded cause. The activity
ledger lists recent interactions (filterable: All / Delivered / Issues) with total, AI and Telegram timings, the
serving model and any failover path. **Export** (download icon) produces a CSV for reporting.

### 5.10 Console controls

| Control | Function |
|---|---|
| **Live** switch | Full refresh every 60 seconds and AI quota every 15 seconds while the tab is visible |
| Download icon | Export activity ledger as CSV |
| Theme icon | Toggle light / dark theme (remembered per browser) |
| Refresh icon | Immediate refresh |
| Sign-out icon | Remove the stored key from this browser |

---

## 6. Health classification model

| Severity | Indicator | Triggering conditions |
|---|---|---|
| **Operational** | ✓ green | All checks passing |
| **Degraded** | ! amber | p95 response > 15 s; polling bot has unread updates; a live AI probe failed; a model ≥ 80 % of any quota or rate-limited in the last 15 min |
| **Needs attention** | ▲ orange | Any failed or cut-off reply; webhook queue > 5; Telegram delivery error within 60 min; **every** AI model rate-limited |
| **Outage** | ✕ red | A bot is unreachable, or the database is unavailable |

The overall status equals the **highest** severity among active findings. Severity is always communicated by icon and
label in addition to colour, for accessibility.

**Interaction outcomes**

| Outcome | Meaning |
|---|---|
| Delivered | Reply sent successfully |
| Failed | Every AI model failed, or Telegram rejected the reply |
| Cut off | Work started but never completed: the platform's execution limit ended it |
| In progress | Started less than 60 seconds ago |

---

## 7. Alerting and escalation

| Parameter | Value |
|---|---|
| Evaluation frequency | Every 10 minutes (Cloudflare Cron Trigger) |
| Evaluation window | Last 30 minutes |
| Alert threshold | *Needs attention* or *Outage* |
| De-duplication | A notification is sent only when the alert level **changes** |
| Recovery notice | Sent automatically when the service returns to *Operational* |
| Channel | Telegram direct message from the bot to the owner, with a link to the console |

**Enabling alerts**

1. Press **Start** in a direct chat with the bot (required once so the bot may message you).
2. Obtain your numeric Telegram user ID (for example, from `@userinfobot`).
3. Register it as a secret, then use **Send test alert** in the console to confirm delivery:

```powershell
npx.cmd wrangler secret put ALERT_CHAT_ID
```

---

## 8. Operational runbook

| Finding | Likely cause | Recommended action |
|---|---|---|
| Replies **cut off** | AI provider slower than the platform's ~30 s window | Run a live probe; if one model is slow, remove it from `GEMINI_MODEL` or lower `LLM_TIMEOUT_MS` |
| Replies **failed**, "no AI answered" | All providers rate limited or down | Probe models; wait for quota reset or add a provider key |
| High failover count | Primary model intermittently rate limited | Acceptable short-term; review the model order if sustained |
| Webhook queue > 5 | Worker errors or Telegram cannot reach the Worker | Check the bot card's last error; re-run `/setup?key=…` |
| Telegram delivery error | Wrong secret, invalid certificate or Worker outage | Verify `WEBHOOK_SECRET`; redeploy; re-run setup |
| Bot unreachable | Token revoked or regenerated | Update `TELEGRAM_BOT_TOKEN` (or `MONITOR_BOT_TOKENS`) and redeploy |
| Database offline | D1 incident or binding misconfiguration | Check the Cloudflare status page; verify `wrangler.toml` binding |
| Polling bot has unread updates | The local client that reads it is not running | Start the client (for example, the Claude Code Telegram channel) |
| Birthday scheduler not completed | Cron failed or AI unavailable at 00:00 IST | Review the incident log; wishes fall back to a built-in message |

**Live log stream** for deeper diagnostics:

```powershell
npx.cmd wrangler tail witty-bot
```

---

## 9. Data governance and privacy

| Data | Retention | Content |
|---|---|---|
| `bot_events` (telemetry) | Most recent 1,000 records | Timestamp, type, chat type, outcome, timings, model, failure reason. **No message text, no user identities.** |
| `settings` | Indefinite (2 rows) | Last alert level and time |
| Health API responses | Not stored | Computed on request |

Purge telemetry at any time:

```powershell
npx.cmd wrangler d1 execute witty-bot-db --remote --command "DELETE FROM bot_events"
```

---

## 10. Configuration reference

| Name | Type | Required | Purpose |
|---|---|---|---|
| `DASHBOARD_KEY` | Secret | Recommended | Console access key (falls back to `WEBHOOK_SECRET` if unset) |
| `MONITOR_BOT_TOKENS` | Secret | Optional | Comma-separated tokens of additional bots to monitor |
| `ALERT_CHAT_ID` | Secret | Optional | Telegram user ID that receives alerts; alerting is disabled without it |
| `DASHBOARD_URL` | Variable | Optional | Console link included in alert messages |
| `LLM_TIMEOUT_MS` | Variable | Optional | Per-AI-call timeout, default 9000 ms |
| `GEMINI_MODEL` | Variable | Optional | Ordered, comma-separated Gemini models |
| `GEMINI_LIMITS` | Variable | Optional | Gemini quota for the usage meters, e.g. `rpm=15,rpd=500,tpm=250000` (defaults are estimates) |
| `GROQ_LIMITS` | Variable | Optional | Override Groq limits not supplied by its headers (e.g. `rpm=30,tpd=200000`) |

**Endpoints**

| Method & path | Auth | Description |
|---|---|---|
| `GET /dashboard` | None (shell only) | Console page |
| `GET /api/health` | Bearer key | Full health report (JSON) |
| `GET /api/health?probe=1` | Bearer key | Health report plus live AI probes |
| `GET /api/usage` | Bearer key | AI quota and usage per model (polled every 15 s by the console) |
| `POST /api/alert-test` | Bearer key | Sends a test alert to `ALERT_CHAT_ID` |

---

## 11. Cost and capacity

All components run within free tiers: Cloudflare Workers (100,000 requests/day), Cron Triggers, and D1 (5 GB storage,
5 million reads/day). Monitoring adds approximately 150 scheduled checks per day plus one API call per console refresh,
far below free-tier ceilings. AI probes are on-demand only.

---

## 12. Glossary

| Term | Definition |
|---|---|
| **Availability** | Share of completed interactions that were delivered |
| **SLI** | Service-level indicator: a measured aspect of service quality |
| **p50 / p95** | 50th / 95th percentile: the time within which 50% / 95% of replies complete |
| **Failover** | Automatic switch to the next AI model after a failure or timeout |
| **Cut off** | An interaction terminated by the hosting platform before completion |
| **MTTD** | Mean time to detect an issue |
| **Webhook queue** | Updates Telegram is holding because it could not deliver them yet |

---

## 13. Revision history

| Date | Version | Change |
|---|---|---|
| 2026-12-14 | 1.0 | Initial health dashboard: status, timings, bot checks, AI probes |
| 2026-12-14 | 2.0 | Rebranded as HUNT's BOTS; Material Design 3 UI; availability SLI, volume trend, engagement heatmap, community insights, incident log, CSV export, theme and live controls, Telegram alerting |
