# Product

<!-- impeccable:product-schema 1 -->

> Facts marked *(inferred)* were not confirmed in an interview: the owner asked for the redesign to be finished without questions, so they come from the repository and the request.

## Platform

web

## Users

One owner (the person who deployed the bot) checks the dashboard, usually on a phone or laptop, often late at night, to see whether the bot is healthy, how close it is to the free-plan limits, and to manage what the bot knows (memes, members). *(inferred)* No other roles: access is a single dashboard key.

## Product Purpose

A witty Telegram group bot for one friends' group. The dashboard is its control room: health and uptime, AI quota, Cloudflare free-plan usage, messages processed, the incident log, the activity ledger, members (nicknames, birthdays) and the meme bank. Success: the owner knows in one glance whether anything needs them, and can act (probe the AI, send a test alert, add memes) without leaving the page.

## Positioning

A personal bot running entirely on free tiers (Cloudflare Workers Free, D1, free Gemini and Groq models). The dashboard counts its own usage against those limits, which no hosted dashboard shows.

## Operating Context

Opened from a bookmark; data comes from `/api/health` (every 60 s) and `/api/usage` (every 15 s) while Live is on. Time zones that matter: IST (the group) and UTC (Cloudflare resets), US Pacific (Gemini resets).

## Capabilities and Constraints

- Single HTML page served by the Worker (`src/dashboard.js`), no build step, no framework; fonts from Google Fonts.
- Must stay small and fast: the Worker has a 10 ms CPU budget per request on the free plan (the page itself is static text).
- Message content is never shown or stored on the dashboard; member names, nicknames and birthdays are.
- Dark theme is the default, a light theme is available.

## Brand Commitments

- Name: HUNT's BOTS, ops center.
- The owner chose an Iron Man HUD theme: deep red and gold, the arc reactor as the status emblem. It must stay recognisable.
- Public repository: no real member names, chat IDs, keys or explicit words in committed files.

## Evidence on Hand

Real live data only (health checks, usage counts, members, memes). No testimonials, logos or marketing claims exist or should be invented.

## Product Principles

1. Status first: anything that needs the owner is visible without scrolling.
2. Every figure says what it counts and against which limit.
3. Free-tier frugality: no feature that costs AI calls or CPU just to look good.
4. Legible before atmospheric: the theme decorates the frame, never the numbers.

## Accessibility & Inclusion

WCAG AA contrast in both themes, full keyboard use, reduced-motion respected. *(inferred)*
