# Design: HUNT's BOTS dashboard

The dashboard (`src/dashboard.js`) is an Iron Man HUD control room: armour red, gold trim, an arc reactor. Legibility comes first; the theme decorates the frame, never the numbers.

## The signature

The arc reactor at the top of Overview is the status record, not decoration:

- Outer ring: 144 segments, one per 10-minute health check over the last 24 hours, read clockwise from the top (24 h ago) to the gold tick (now). Blue = operational, orange/red = degraded/outage, dark = no check. Hover a segment for its time and problems.
- Inner arc: 7-day availability, coloured by the current status.

## Colour (dark default, light available)

| Role | Dark | Use |
| --- | --- | --- |
| Ground | `#140f0e` warm graphite | page |
| Panel | `#1d1615` | panels, flat, 1 px warm rule |
| Brand | `#8c1322` armour red | the top bar only, plus each panel's chamfered corner |
| Trim / accent | `#f2b84b` gold | actions, the selected tab, focus |
| Data | `#6fcdf4` reactor blue | every chart series, meter and heat step |
| Status | green / orange / red-orange / red | state only, always with an icon and a word |

Gold never colours data; blue never marks an action.

## Type

- Oxanium (chamfered, armour-cut): wordmark, headings, big figures.
- Saira: everything read; labels are sentence case, never tracked capitals.
- JetBrains Mono: only times and numbers in tables and chart axes.
- Material Symbols Sharp: icons.

## Layout

Top bar (status, IST clock, Live, theme, refresh, sign out) over a tab row. The open tab lives in the URL (`#overview`, `#ai`, `#sys`, `#group`, `#log`).

- Overview: status band (reactor, headline, problems, six readouts), then Performance and Messages beside Limits today.
- AI: quota per model, then the failover chain and live probe.
- Systems: uptime strip, incident log beside bots and platform services, Cloudflare usage.
- Group: engagement heatmap beside community, members, meme bank.
- Log: the activity table with filters and CSV export.

Spacing uses the 4 px scale tokens (`--space-*`). Panels are flat with one chamfered top-right corner; rows inside a panel are separated by rules, never boxed.

## Motion

State changes only (toggles, the snack). Reduced motion is respected.
