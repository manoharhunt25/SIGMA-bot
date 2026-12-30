// HUNT's BOTS: health dashboard page. Iron Man HUD look (dark by default, light available), five tabs:
// Overview, AI, Systems, Group, Log. Holds no data itself: it asks /api/health and /api/usage with the
// dashboard key the visitor enters (kept in their browser). The open tab lives in the URL (#ai, #log...).
// Design notes: PRODUCT.md and .impeccable/surfaces/src-dashboard-js.md.
export const DASHBOARD_HTML = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>HUNT's BOTS · Health</title>
<meta name="description" content="Health, usage and memory of the HUNT's BOTS Telegram bot.">
<meta name="robots" content="noindex">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Oxanium:wght@500;600;700&family=Saira:wght@400;500;600&family=JetBrains+Mono:wght@400;500&family=Material+Symbols+Sharp:opsz,wght,FILL,GRAD@24,400,0,0&display=swap" rel="stylesheet">
<style>
/* Hallmark · shape: app screen · genre: atmospheric · theme: brand · redesign: full
 * paper: oklch(17% 0.012 30) · accent: oklch(80% 0.13 78) · display: Oxanium · body: Saira
 * nav: kept (top bar and tabs, now in the URL) · signature: the arc reactor ring, one segment per 10-minute health check of the last 24 h · states: loading, signed out, empty, error, full
 * axes: graphite/Oxanium/gold · posture: armour-red top bar as a declared brand field · contrast: pass · v2.0.0 */
/* Hallmark · pre-emit critique: P4 H5 E4 S5 R4 V4 · weakest: P, a status screen argues little; the reactor makes it argue that 24 h of checks are the status */
/* Hallmark · waive 37 · the fourth family is Material Symbols, loaded only for icon ligatures · it sets no text, it draws the icons */
:root{
 --color-paper:#140f0e;--color-paper-2:#1d1615;--color-paper-3:#2a201e;
 --color-ink:#f4eadf;--color-ink-2:#dccfc2;--color-muted:#b5a191;
 --color-rule:#3d302c;--color-rule-strong:#5a4740;
 --color-accent:#f2b84b;--color-accent-ink:#1d1305;--color-focus:#ffd27a;
 --color-brand:#8c1322;--color-brand-2:#6e0d19;--color-on-brand:#fbefe4;--color-trim:#d9a441;
 --color-data:#6fcdf4;--color-data-2:#2f7fa6;--color-track:#2b2120;
 --good:#3ddc84;--warning:#ffa53a;--serious:#ff7043;--critical:#ff4d63;--color-on-alert:#1a0508;
 --h0:#241b19;--h1:#16323f;--h2:#1b4a5f;--h3:#22678a;--h4:#2f86b2;--h5:#4daad6;--h6:#9fdcf6;
 --opaque:#000;
 --font-display:"Oxanium",ui-sans-serif,system-ui,sans-serif;--font-body:"Saira",ui-sans-serif,system-ui,sans-serif;--font-outlier:"JetBrains Mono",ui-monospace,monospace;--font-icon:"Material Symbols Sharp";
 --text-xs:.8125rem;--text-sm:.875rem;--text-md:1rem;--text-lg:1.2rem;--text-xl:1.44rem;--text-2xl:1.728rem;--text-3xl:2.074rem;
 --space-2xs:4px;--space-xs:8px;--space-sm:12px;--space-md:16px;--space-lg:24px;--space-xl:40px;
 --dur-micro:120ms;--dur-short:220ms;--ease-out:cubic-bezier(.16,1,.3,1);
 --container:1280px;--gutter:24px;--cut:14px;--radius:2px;
 color-scheme:dark}
:root[data-theme=light]{
 --color-paper:#eef0f2;--color-paper-2:#fbfaf9;--color-paper-3:#e6e3e0;
 --color-ink:#1d1715;--color-ink-2:#3a302c;--color-muted:#5e514a;
 --color-rule:#d6d0cb;--color-rule-strong:#b3a8a0;
 --color-accent:#8a5a00;--color-accent-ink:#fffaf1;--color-focus:#8a5a00;
 --color-brand:#9e1427;--color-brand-2:#7d0f1f;--color-on-brand:#fff6ee;--color-trim:#d9a441;
 --color-data:#0b6fa4;--color-data-2:#7fb7d6;--color-track:#e4e0dc;
 --good:#0b8450;--warning:#a65800;--serious:#bf4416;--critical:#c0122c;--color-on-alert:#fff6f6;
 --h0:#e8e4e1;--h1:#d3e6f1;--h2:#a9cfe5;--h3:#74b1d6;--h4:#3e8fc1;--h5:#16699e;--h6:#0b4670;
 color-scheme:light}
*,*::before,*::after{box-sizing:border-box}
html,body{overflow-x:clip}
html{background:var(--color-paper);scrollbar-color:var(--color-rule-strong) var(--color-paper);scroll-padding-top:120px}
body{margin:0;min-height:100vh;background:var(--color-paper);color:var(--color-ink);font-family:var(--font-body);font-size:var(--text-md);line-height:1.5;-webkit-font-smoothing:antialiased;caret-color:var(--color-accent)}
::selection{background:color-mix(in oklab,var(--color-accent) 30%,transparent);color:var(--color-ink)}
:focus-visible{outline:2px solid var(--color-focus);outline-offset:2px}
h1,h2,h3{margin:0;font-family:var(--font-display);font-weight:600;letter-spacing:-.01em;line-height:1.15;overflow-wrap:break-word;min-width:0;text-wrap:balance}
p{margin:0;text-wrap:pretty}
button,input,textarea{font:inherit;color:inherit}
svg{display:block}
[hidden]{display:none!important}
.ms{font-family:var(--font-icon);font-weight:normal;font-style:normal;font-size:20px;line-height:1;display:inline-block;font-feature-settings:"liga";user-select:none;vertical-align:middle;flex:none}
.num{font-family:var(--font-outlier);font-variant-numeric:tabular-nums}
.muted{color:var(--color-muted)}.small{font-size:var(--text-sm)}
.vh{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.meta{display:flex;flex-wrap:wrap;column-gap:var(--space-sm);row-gap:2px;color:var(--color-muted);font-size:var(--text-sm)}
.wrap{max-width:var(--container);margin:0 auto;padding-inline:var(--gutter)}

/* shell: an armour-red bar, then the tab row */
.top{position:sticky;top:0;z-index:20;background:var(--color-paper)}
.bar{background:var(--color-brand);color:var(--color-on-brand);border-bottom:2px solid var(--color-trim)}
.bar .wrap{display:flex;align-items:center;gap:var(--space-sm);min-height:60px}
.brand{display:flex;align-items:center;gap:var(--space-sm);margin-right:auto;min-width:0}
.brand b{display:block;font:700 var(--text-lg)/1.1 var(--font-display);letter-spacing:.02em;white-space:nowrap}
.brand span{display:block;font-size:var(--text-xs);color:color-mix(in oklab,var(--color-on-brand) 80%,var(--color-brand))}
.mark{width:34px;height:34px}.mark circle{fill:none;stroke:var(--color-on-brand)}.mark .core{fill:var(--color-trim);stroke:none}
.state{font-variant-numeric:tabular-nums;display:inline-flex;align-items:center;gap:var(--space-xs);padding:var(--space-2xs) var(--space-sm) var(--space-2xs) var(--space-xs);border-radius:999px;background:var(--color-brand-2);font-size:var(--text-sm);font-weight:500;white-space:nowrap}
.clk{font-size:var(--text-sm);min-width:7.5em;text-align:right}
.bar .ib{color:var(--color-on-brand)}.bar .ib:hover{background:var(--color-brand-2)}
.bar .switch{color:var(--color-on-brand)}
.tabs{display:flex;gap:2px;overflow-x:auto;scrollbar-width:none;border-bottom:1px solid var(--color-rule)}
.tabs button{display:flex;align-items:center;gap:var(--space-xs);min-height:48px;padding:0 var(--space-md);border:0;border-bottom:2px solid transparent;margin-bottom:-1px;background:none;color:var(--color-muted);font-size:var(--text-md);font-weight:500;cursor:pointer;white-space:nowrap;transition:color var(--dur-micro),background-color var(--dur-micro)}
.tabs button:hover{color:var(--color-ink);background:var(--color-paper-3)}
.tabs button[aria-selected=true]{color:var(--color-ink);border-bottom-color:var(--color-accent)}
.tabs button[aria-selected=true] .ms{color:var(--color-accent)}
.bdg{display:inline-grid;place-items:center;min-width:20px;height:20px;padding:0 var(--space-xs);border-radius:999px;background:var(--critical);color:var(--color-on-alert);font:600 var(--text-xs)/1 var(--font-body)}
.bdg.dot{min-width:10px;width:10px;height:10px;padding:0}
.switch{display:flex;align-items:center;gap:var(--space-xs);font-size:var(--text-sm);font-weight:500;cursor:pointer;min-height:40px}
.switch input{appearance:none;width:36px;height:20px;border-radius:10px;border:1px solid currentColor;margin:0;position:relative;cursor:pointer;background:transparent}
.switch input::after{content:"";position:absolute;top:3px;left:3px;width:12px;height:12px;border-radius:50%;background:currentColor;opacity:.55;transition:transform var(--dur-short) var(--ease-out),opacity var(--dur-short)}
.switch input:checked{background:var(--color-brand-2)}.switch input:checked::after{transform:translateX(16px);opacity:1;background:var(--color-trim)}

/* page grid and panels: flat, one chamfered corner trimmed in red */
main{padding-block:var(--space-lg) var(--space-xl)}
.grid{display:grid;grid-template-columns:repeat(12,minmax(0,1fr));gap:var(--space-md);margin-bottom:var(--space-md)}
.s4{grid-column:span 4}.s5{grid-column:span 5}.s6{grid-column:span 6}.s7{grid-column:span 7}.s8{grid-column:span 8}.s12{grid-column:1/-1}
.stack{display:flex;flex-direction:column;gap:var(--space-md)}
.panel{position:relative;isolation:isolate;min-width:0;padding:20px;background:var(--color-rule);clip-path:polygon(0 0,calc(100% - var(--cut)) 0,100% var(--cut),100% 100%,0 100%)}
.panel::before{content:"";position:absolute;inset:1px;z-index:-1;background:var(--color-paper-2);clip-path:polygon(0 0,calc(100% - var(--cut) + .4px) 0,100% calc(var(--cut) - .4px),100% 100%,0 100%)}
.panel::after{content:"";position:absolute;top:0;right:0;width:var(--cut);height:var(--cut);background:linear-gradient(to bottom left,transparent calc(50% - 1.5px),var(--color-brand) calc(50% - 1.5px),var(--color-brand) calc(50% + 1.5px),transparent calc(50% + 1.5px))}
.grid>.panel,.stack>.panel{margin:0}
main>.panel,main>div>.panel{margin-bottom:var(--space-md)}
.ph{display:flex;align-items:flex-start;gap:var(--space-sm);margin-bottom:var(--space-md);flex-wrap:wrap}
.ph>.ms{color:var(--color-muted);font-size:22px;margin-top:2px}
.pt{flex:1;min-width:12rem}.pt h2{font-size:var(--text-lg)}.pt p{margin-top:var(--space-2xs);color:var(--color-muted);font-size:var(--text-sm);max-width:65ch}
.tools{display:flex;gap:var(--space-xs);align-items:center;flex-wrap:wrap}
.sect{display:flex;align-items:flex-end;gap:var(--space-sm);flex-wrap:wrap;margin:0 0 var(--space-sm)}
.sect h2{font-size:var(--text-xl)}.sect p{color:var(--color-muted);font-size:var(--text-sm);max-width:65ch;margin-top:var(--space-2xs)}.sect>div{flex:1;min-width:14rem}

/* status band: the reactor, the headline, the readouts */
.status{display:grid;grid-template-columns:auto minmax(0,1fr) minmax(0,1.15fr);gap:var(--space-lg) 32px;align-items:center;padding:var(--space-lg)}
.rx{display:flex;flex-direction:column;align-items:center;gap:var(--space-xs);width:212px}
.reactor{width:212px;height:212px}
.reactor .cell{stroke-width:3.2;stroke-linecap:butt}
.reactor .trk{fill:none;stroke:var(--color-track);stroke-width:4}
.reactor .arc{fill:none;stroke-width:4;stroke-linecap:round}
.reactor .tick{stroke:var(--color-rule-strong);stroke-width:1}
.reactor .now{stroke:var(--color-accent);stroke-width:2.5}
.reactor .ring2{fill:none;stroke:var(--color-rule-strong);stroke-width:1;stroke-dasharray:3 5}
.reactor .big{font:600 34px var(--font-display);fill:var(--color-ink);text-anchor:middle}
.reactor .lbl{font:500 10px var(--font-body);fill:var(--color-muted);text-anchor:middle}
.rx p{font-size:var(--text-xs);color:var(--color-muted);text-align:center;max-width:28ch}
.greet{font-size:var(--text-sm);color:var(--color-muted)}
.head{display:flex;align-items:center;gap:var(--space-sm);margin:var(--space-xs) 0 var(--space-sm)}
.head h1{font-size:var(--text-2xl)}.head .ms{font-size:30px}
.probs{margin:0 0 var(--space-sm);padding:0;list-style:none}.probs li{display:flex;gap:var(--space-xs);align-items:flex-start;margin:var(--space-xs) 0;font-size:var(--text-sm)}.probs .ms{font-size:18px}
.figs{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(9.5rem,100%),1fr));gap:1px;border:1px solid var(--color-rule);margin:0}
.figs>div{padding:var(--space-sm) var(--space-md);min-width:0;box-shadow:0 0 0 1px var(--color-rule)}
.figs dt{font-size:var(--text-sm);color:var(--color-muted);line-height:1.3}
.figs dd{margin:var(--space-2xs) 0 0;font:600 var(--text-xl)/1.1 var(--font-display);font-variant-numeric:tabular-nums}
.figs.r3{grid-template-columns:repeat(3,minmax(0,1fr))}.figs.r2{grid-template-columns:repeat(2,minmax(0,1fr))}
.figs dd.good{color:var(--good)}.figs dd.serious{color:var(--serious)}.figs dd.critical{color:var(--critical)}

/* controls */
.btn{display:inline-flex;align-items:center;justify-content:center;gap:var(--space-xs);min-height:40px;padding:0 var(--space-md);border:1px solid transparent;border-radius:var(--radius);background:var(--color-accent);color:var(--color-accent-ink);font-size:var(--text-sm);font-weight:600;cursor:pointer;transition:background-color var(--dur-micro),border-color var(--dur-micro)}
.btn:hover{background:color-mix(in oklab,var(--color-accent) 86%,var(--color-ink))}
.btn:active{background:color-mix(in oklab,var(--color-accent) 75%,var(--color-ink))}
.btn.sec{background:transparent;color:var(--color-ink);border-color:var(--color-rule-strong)}
.btn.sec:hover{background:var(--color-paper-3)}
.btn:disabled{opacity:.55;cursor:not-allowed}
.btn .ms{font-size:18px}
.ib{width:40px;height:40px;border-radius:var(--radius);border:0;background:transparent;color:var(--color-muted);cursor:pointer;display:grid;place-items:center;transition:background-color var(--dur-micro),color var(--dur-micro)}
.ib:hover{color:var(--color-ink);background:var(--color-paper-3)}
.seg{display:inline-flex;border:1px solid var(--color-rule-strong);border-radius:var(--radius)}
.seg button,.fchip{position:relative;min-height:34px;padding:0 var(--space-sm);border:0;background:transparent;color:var(--color-muted);font-size:var(--text-sm);font-weight:500;cursor:pointer;transition:background-color var(--dur-micro),color var(--dur-micro)}
.seg button::after,.fchip::after{content:"";position:absolute;inset:-5px 0}
.seg button+button{border-left:1px solid var(--color-rule-strong)}
.seg button:hover,.fchip:hover{color:var(--color-ink);background:var(--color-paper-3)}
.seg button[aria-pressed=true],.fchip[aria-pressed=true]{background:color-mix(in oklab,var(--color-accent) 16%,transparent);color:var(--color-ink)}
.fchip{border:1px solid var(--color-rule-strong);border-radius:var(--radius)}
.fchip[aria-pressed=true]{border-color:var(--color-accent)}
.chip{--c:var(--color-muted);display:inline-flex;align-items:center;gap:var(--space-xs);padding:var(--space-2xs) var(--space-sm) var(--space-2xs) var(--space-xs);border-radius:999px;border:1px solid color-mix(in oklab,var(--c) 45%,transparent);background:color-mix(in oklab,var(--c) 12%,transparent);color:var(--color-ink);font-size:var(--text-xs);font-weight:500;white-space:nowrap}
.chip .ms{font-size:16px;color:var(--c)}
.chip.good{--c:var(--good)}.chip.warning{--c:var(--warning)}.chip.serious{--c:var(--serious)}.chip.critical{--c:var(--critical)}
.c-good{color:var(--good)}.c-warning{color:var(--warning)}.c-serious{color:var(--serious)}.c-critical{color:var(--critical)}

/* rows, meters, empty states */
.rows{display:flex;flex-direction:column}
.item{display:flex;gap:var(--space-sm);align-items:center;padding:var(--space-sm) 0;border-top:1px solid var(--color-rule)}
.item:first-child{border-top:0;padding-top:0}.item:last-child{padding-bottom:0}
.item>.ms{color:var(--color-muted);font-size:22px}
.item .t{flex:1;min-width:0}.item .t b{display:block;font-weight:600}
.meter{height:8px;background:var(--color-track);margin-top:var(--space-xs)}
.meter i{display:block;height:100%;background:var(--color-data);-webkit-mask:repeating-linear-gradient(90deg,var(--opaque) 0 6px,transparent 6px 8px);mask:repeating-linear-gradient(90deg,var(--opaque) 0 6px,transparent 6px 8px)}
.meter i.warning{background:var(--warning)}.meter i.serious{background:var(--serious)}.meter i.critical{background:var(--critical)}
.mrow{display:flex;justify-content:space-between;gap:var(--space-xs);align-items:baseline}
.mrow span:first-child{font-size:var(--text-sm);color:var(--color-ink-2)}.mrow span:last-child{font-size:var(--text-sm);color:var(--color-muted)}
.mval{font:600 var(--text-lg)/1.2 var(--font-display);margin-top:2px}.mval small{font:400 var(--text-sm) var(--font-body);color:var(--color-muted)}
.src{font-size:var(--text-xs);color:var(--color-muted);margin-top:var(--space-2xs)}
.mgrid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(14rem,100%),1fr));gap:var(--space-md) var(--space-lg)}
.lim{display:flex;flex-direction:column;gap:var(--space-md)}
.lim .lh{font:600 var(--text-sm) var(--font-body);color:var(--color-muted);margin-top:var(--space-xs)}
.notes{display:flex;flex-direction:column;gap:var(--space-xs);font-size:var(--text-sm);color:var(--color-muted);margin-top:var(--space-md)}
.notes>div{display:flex;gap:var(--space-xs);align-items:flex-start}.notes .ms{font-size:18px}
.empty{display:flex;gap:var(--space-sm);align-items:center;color:var(--color-muted);padding:var(--space-md);border:1px dashed var(--color-rule-strong)}
.chain{display:flex;flex-wrap:wrap;gap:var(--space-xs);align-items:center;margin-bottom:var(--space-md)}
.chain .ms{color:var(--color-muted);font-size:18px}

/* charts */
.chart{position:relative}.chart svg{width:100%}
.ax{font:500 11px var(--font-outlier);fill:var(--color-muted)}
.ax.end{text-anchor:end}.ax.mid{text-anchor:middle}
.gl{stroke:var(--color-rule)}.base{stroke:var(--color-rule-strong)}
.legend{display:flex;gap:var(--space-md);flex-wrap:wrap;font-size:var(--text-xs);color:var(--color-muted);margin-top:var(--space-sm);align-items:center}
.legend i{display:inline-block;width:10px;height:10px;margin-right:var(--space-xs);vertical-align:-1px}
#tip{position:fixed;pointer-events:none;background:var(--color-paper-3);border:1px solid var(--color-rule-strong);color:var(--color-ink);padding:var(--space-xs) var(--space-sm);font-size:var(--text-xs);line-height:1.5;display:none;z-index:40;max-width:320px}
#tip b{font-weight:600}
.split{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.2fr);gap:var(--space-lg);align-items:end}

/* tables */
.scroll{max-height:460px;overflow:auto}
table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}
th,td{text-align:left;padding:var(--space-sm) var(--space-sm);border-bottom:1px solid var(--color-rule);vertical-align:top}
th{font-size:var(--text-sm);font-weight:500;color:var(--color-muted);white-space:nowrap;background:var(--color-paper-2)}
td{font-size:var(--text-sm)}td.n,th.n{text-align:right}td.n,td.tm{font-family:var(--font-outlier);font-size:var(--text-xs);white-space:nowrap}
tbody tr:hover td{background:var(--color-paper-3)}
.nick{display:inline-block;padding:1px var(--space-xs);border:1px solid var(--color-rule-strong);font-size:var(--text-xs)}
.mood{display:inline-block;padding:0 var(--space-xs);margin:1px 0;border:1px solid var(--color-rule-strong);font-size:var(--text-xs);color:var(--color-ink-2)}
.soon{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(10rem,100%),1fr));gap:1px;background:var(--color-rule);border:1px solid var(--color-rule);margin-bottom:var(--space-md)}
.soon>div{background:var(--color-paper-2);padding:var(--space-sm) var(--space-md)}
.soon .cd{font:600 var(--text-xl)/1.1 var(--font-display);display:flex;align-items:center;gap:var(--space-xs)}
.soon .today .cd{color:var(--color-accent)}
.soon b{display:block;margin-top:var(--space-xs);font-weight:600}.soon span{font-size:var(--text-sm);color:var(--color-muted)}
.mtxt{width:100%;resize:vertical;min-height:120px;padding:var(--space-sm);border:1px solid var(--color-rule-strong);border-radius:var(--radius);background:var(--color-paper);font:var(--text-sm)/1.6 var(--font-outlier)}
.mtxt:focus-visible,.field input:focus-visible{outline-offset:-2px}
.mh{margin:var(--space-lg) 0 var(--space-sm);font-size:var(--text-md)}

/* login, loading, snack, footer */
.login{max-width:26rem;margin:10vh auto 0;padding:32px 28px;text-align:center}
.login .reactor{margin:0 auto var(--space-sm);width:168px;height:168px}
.login h1{font-size:var(--text-2xl)}.login .sub{margin-top:var(--space-xs);color:var(--color-muted)}
.field{margin:var(--space-lg) 0 var(--space-sm);text-align:left}.field label{display:block;font-size:var(--text-sm);font-weight:500;color:var(--color-ink-2);margin-bottom:var(--space-xs)}
.field input{width:100%;min-height:44px;padding:0 var(--space-sm);border-radius:var(--radius);border:1px solid var(--color-rule-strong);background:var(--color-paper);font:var(--text-md) var(--font-outlier)}
.err{color:var(--critical);min-height:1.5em;margin-top:var(--space-sm);font-size:var(--text-sm)}
.sk{background:var(--color-paper-3);height:16px;margin:var(--space-sm) 0}
.js .snack{position:fixed;left:50%;bottom:24px;z-index:50;transform:translate(-50%,16px);opacity:0;visibility:hidden;background:var(--color-paper-3);border:1px solid var(--color-rule-strong);color:var(--color-ink);padding:var(--space-sm) var(--space-md);font-size:var(--text-sm);transition:transform var(--dur-short) var(--ease-out),opacity var(--dur-short),visibility 0s linear var(--dur-short)}
.js .snack.on{transform:translate(-50%,0);opacity:1;visibility:visible;transition-delay:0s}
footer{color:var(--color-muted);font-size:var(--text-xs);padding-top:var(--space-sm)}

@media (max-width:1100px){.status{grid-template-columns:auto minmax(0,1fr)}.status .figs{grid-column:1/-1}}
@media (max-width:960px){.s4,.s5,.s6,.s7,.s8{grid-column:1/-1}.split{grid-template-columns:1fr}}
@media (max-width:700px){:root{--gutter:16px}.clk,.switch span,.brand span{display:none}.state{padding:var(--space-2xs) var(--space-xs)}.state .lb{display:none}.tabs button{padding:0 var(--space-sm)}.tabs .lb{font-size:var(--text-sm)}}
@media (max-width:600px){.status{grid-template-columns:1fr;padding:var(--space-md)}.rx{width:100%}.figs.r3{grid-template-columns:repeat(2,minmax(0,1fr))}.panel{padding:var(--space-md)}.bar .wrap{gap:2px}.brand b{font-size:var(--text-md)}.mark{width:28px;height:28px}th,td{padding:var(--space-xs) var(--space-xs)}}
@media (prefers-reduced-motion:reduce){*,*::before,*::after{animation-duration:.01ms!important;animation-iteration-count:1!important;transition-duration:.01ms!important;scroll-behavior:auto!important}}
</style></head><body><div id="root"><div class="top"><div class="bar"><div class="wrap"><div class="brand"><div><b>HUNT’s BOTS</b><span>Ops center</span></div></div></div></div></div><main class="wrap" aria-busy="true"><section class="panel"><p class="muted">Connecting to the bot…</p><div class="sk" style="width:60%"></div><div class="sk" style="width:40%"></div></section></main></div><div id="tip"></div><div class="snack" id="snack" role="status"></div>
<noscript><p style="padding:24px">The dashboard needs JavaScript to load the bot's data.</p></noscript>
<script>
document.documentElement.classList.add("js");
const $=(s,r)=>(r||document).querySelector(s);
const esc=(s)=>String(s==null?"":s).replace(/[&<>"]/g,(c)=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const secs=(ms)=>ms==null?"–":ms<1000?ms+" ms":(ms/1000).toFixed(ms<10000?1:0)+" s";
const pctf=(x)=>x==null?"–":(x>=0.9995?"100":(x*100).toFixed(x>=0.99?1:0))+"%";
const ago=(ts)=>{const m=Math.round((Date.now()-ts)/60000);return m<1?"just now":m<60?m+" min ago":m<1440?Math.round(m/60)+" h ago":Math.round(m/1440)+" d ago"};
const fmtN=(n)=>n==null?"–":n>=1e6?(n/1e6).toFixed(1).replace(/\\.0$/,"")+"M":n>=1e4?Math.round(n/1e3)+"k":n>=1e3?(n/1e3).toFixed(1).replace(/\\.0$/,"")+"k":String(n);
const dur=(ms)=>{if(ms==null)return "–";const m=Math.max(0,Math.round(ms/60000));return m<1?"under a minute":m<60?m+" min":Math.floor(m/60)+" h"+(m%60?" "+(m%60)+" min":"")};
const LV={good:["check_circle","Operational"],warning:["error","Degraded"],serious:["warning","Attention"],critical:["cancel","Outage"]};
const HERO={good:"Systems nominal",warning:"Performance degraded",serious:"Attention required",critical:"Service disruption"};
const ST={sent:["good","Delivered"],failed:["critical","Failed"],cut_off:["serious","Cut off"],running:["warning","In progress"]};
const DOT={good:"var(--good)",warning:"var(--warning)",serious:"var(--serious)",critical:"var(--critical)"};
const QL={good:"Within limits",warning:"Approaching limit",serious:"Near limit",critical:"Rate limited"};
const MN={rpm:"Requests per minute",rpd:"Requests today",tpm:"Tokens per minute",tpd:"Tokens today"};
const SRC={live:"Live from provider headers",published:"Published free-tier limit",estimate:"Estimated limit (Google sets it per project)",configured:"Limit you configured","from 429":"Learned from a rate-limit error"};
const CFN={requests:"Runs today",rowsRead:"Database reads today",rowsWritten:"Database writes today",storage:"Database size"};
const full=(n)=>Number(n||0).toLocaleString("en-US");
const mb=(n)=>(n/1e6).toFixed(n<1e7?2:0)+" MB";
const TABS=[["overview","Overview","radar"],["ai","AI","memory"],["sys","Systems","dns"],["group","Group","groups"],["log","Log","list_alt"]];
const OLDTAB={rel:"sys",act:"group"};
const chip=(lvl,text)=>'<span class="chip '+lvl+'"><span class="ms" aria-hidden="true">'+LV[lvl][0]+'</span>'+esc(text||LV[lvl][1])+'</span>';
const icon=(n,cls)=>'<span class="ms'+(cls?" "+cls:"")+'" aria-hidden="true">'+n+'</span>';
const ibtn=(id,ic,t)=>'<button type="button" class="ib" id="'+id+'" title="'+t+'" aria-label="'+t+'">'+icon(ic)+'</button>';
const meta=(...xs)=>'<span class="meta">'+xs.filter(Boolean).map(x=>'<span>'+x+'</span>').join("")+'</span>';
const fig=(l,v,cls)=>'<div><dt>'+l+'</dt><dd'+(cls?' class="'+cls+'"':'')+'>'+v+'</dd></div>';
const panel=(ic,title,sub,body,tools,id,cls)=>'<section class="panel'+(cls?" "+cls:"")+'"'+(id?' id="'+id+'"':'')+'><div class="ph">'+icon(ic)+'<div class="pt"><h2>'+title+'</h2>'+(sub?'<p>'+sub+'</p>':'')+'</div>'+(tools?'<div class="tools">'+tools+'</div>':'')+'</div>'+body+'</section>';
const pressed=(on)=>' aria-pressed="'+(on?"true":"false")+'"';
const pick=(t)=>{t=OLDTAB[t]||t;return TABS.some(x=>x[0]===t)?t:"overview"};
let usage=null,usageAt=0,upRange=24,crewF="all",memeList=null,memePrev=null,memeDraft="",memeBusy=null,tab=pick(location.hash.slice(1)||localStorage.getItem("hbTab")||"overview");
let key=localStorage.getItem("botHealthKey")||"",data=null,auto=localStorage.getItem("hbAuto")!=="0",view="time",range=24,filter="all",lastLoad=0,ring=[];
const theme=()=>localStorage.getItem("hbTheme")||"dark";
document.documentElement.dataset.theme=theme();
function snack(t){const s=$("#snack");s.textContent=t;s.classList.add("on");clearTimeout(s._t);s._t=setTimeout(()=>s.classList.remove("on"),3200)}
function mark(){return '<svg class="mark" viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="17" stroke-width="1.5" stroke-dasharray="6 3"/><circle cx="20" cy="20" r="11" stroke-width="1.5"/><circle class="core" cx="20" cy="20" r="5.5"/></svg>'}

// The arc reactor: the outer ring is the last 24 h of health checks, one segment per 10 minutes, starting at the
// top (24 h ago) and running clockwise to now. The inner arc is the 7-day availability.
function ringCells(){
 const n=144,slot=6e5,from=Date.now()-n*slot,cells=Array(n).fill(null),rk={good:0,warning:1,serious:2,critical:3};
 for(const c of ((data&&data.uptime&&data.uptime.checks)||[])){if(c.ts<from)continue;const i=Math.min(n-1,Math.floor((c.ts-from)/slot));if(!cells[i]||rk[c.status]>rk[cells[i].status])cells[i]=c}
 return {cells,from,slot};
}
function reactor(pct,lvl,big,label,cells){
 const p=pct==null?0:Math.max(0,Math.min(1,pct)),r=70,c=2*Math.PI*r,n=144;let seg="",ticks="";
 const ln=(a,r1,r2,attrs)=>'<line x1="'+(100+r1*Math.cos(a)).toFixed(2)+'" y1="'+(100+r1*Math.sin(a)).toFixed(2)+'" x2="'+(100+r2*Math.cos(a)).toFixed(2)+'" y2="'+(100+r2*Math.sin(a)).toFixed(2)+'" '+attrs+'/>';
 for(let i=0;i<n;i++){const s=cells&&cells[i];const col=!s?"var(--color-track)":s.status==="good"?"var(--color-data)":DOT[s.status];seg+=ln((i+.5)/n*2*Math.PI-Math.PI/2,84,96,'class="cell" stroke="'+col+'" data-s="'+i+'"')}
 for(let i=0;i<36;i++)ticks+=ln(i*10*Math.PI/180,i%3?61:57,64,'class="tick"');
 return '<svg class="reactor" viewBox="0 0 200 200" role="img" aria-label="'+esc(label)+'">'+
  '<g>'+seg+'</g>'+ln(-Math.PI/2,79,100,'class="now"')+
  '<circle class="trk" cx="100" cy="100" r="'+r+'"/>'+(p?'<circle class="arc" cx="100" cy="100" r="'+r+'" stroke="'+DOT[lvl]+'" stroke-dasharray="'+(p*c).toFixed(1)+' '+c.toFixed(1)+'" transform="rotate(-90 100 100)"/>':'')+
  '<g>'+ticks+'</g><circle class="ring2" cx="100" cy="100" r="50"/>'+
  '<text x="100" y="108" class="big">'+esc(big)+'</text><text x="100" y="128" class="lbl">7-day availability</text></svg>';
}

function shell(inner){
 const d=data;
 return '<div class="top"><header class="bar"><div class="wrap"><div class="brand">'+mark()+'<div><b>HUNT’s BOTS</b><span>Ops center</span></div></div>'+
  '<span class="state" role="status" title="'+LV[d.status][1]+'">'+icon(LV[d.status][0])+'<span class="lb">'+LV[d.status][1]+'</span></span><span class="clk num" id="clk"></span>'+
  '<label class="switch" title="Live updates"><input type="checkbox" id="auto"'+(auto?" checked":"")+'><span>Live</span></label>'+
  ibtn("thm",theme()==="dark"?"light_mode":"dark_mode",theme()==="dark"?"Switch to light theme":"Switch to dark theme")+ibtn("ref","refresh","Refresh now")+ibtn("out","logout","Sign out")+
  '</div></header><nav class="wrap" aria-label="Sections"><div class="tabs" role="tablist">'+TABS.map(([id,l,ic])=>'<button type="button" role="tab" id="tab-'+id+'" aria-controls="panel" aria-selected="'+(tab===id)+'" tabindex="'+(tab===id?0:-1)+'" data-t="'+id+'">'+icon(ic)+'<span class="lb">'+l+'</span>'+badge(id)+'</button>').join("")+'</div></nav></div>'+
  '<main class="wrap" id="panel" role="tabpanel" aria-labelledby="tab-'+tab+'">'+inner+
  '<footer>'+(auto?'Synced '+new Date(d.generatedAt).toLocaleTimeString()+'. Health refreshes every 60 s, quota every 15 s.':'Synced '+new Date(d.generatedAt).toLocaleTimeString()+'. Live updates are paused.')+'</footer></main>';
}

function login(msg){
 $("#root").innerHTML='<main class="wrap"><section class="panel login">'+reactor(null,"good","– –","Signed out",null)+'<h1>HUNT’s BOTS</h1><p class="sub">Enter your dashboard key to open the ops center.</p>'+
 '<div class="field"><label for="k">Dashboard key</label><input id="k" name="key" type="password" autocomplete="current-password"></div>'+
 '<button type="button" class="btn" id="go" style="width:100%">'+icon("power_settings_new")+'Sign in</button><p class="err" role="alert">'+esc(msg||"")+'</p></section></main>';
 $("#go").onclick=()=>{key=$("#k").value.trim();if(!key)return login("Enter the key first.");localStorage.setItem("botHealthKey",key);$("#go").disabled=true;$("#go").lastChild.textContent="Signing in…";load(false,true)};
 $("#k").onkeydown=(e)=>{if(e.key==="Enter")$("#go").click()};$("#k").focus();
}
async function api(path,opts){return fetch(path,Object.assign({headers:{authorization:"Bearer "+key}},opts||{})).catch(()=>null)}
async function load(probe,anim){
 if(!key)return login();
 const r=await api("/api/health"+(probe?"?probe=1":""));
 if(!r){snack("Can't reach the bot. Retrying in a minute.");if(!data)$("#root").innerHTML='<main class="wrap"><section class="panel"><div class="empty">'+icon("cloud_off")+'Can&#39;t reach the bot. The page retries every minute, or reload it now.</div></section></main>';return}
 if(r.status===403){localStorage.removeItem("botHealthKey");key="";return login("That key didn’t work.")}
 const prevAi=data&&data.ai;data=await r.json();if(!probe&&prevAi)data.ai=prevAi;if(data.usage&&!data.usage.error){usage=data.usage;usageAt=Date.now()}lastLoad=Date.now();render();
}

function badge(t){
 const d=data;
 if(t==="sys"){const n=((d.uptime&&d.uptime.outages)||[]).filter(o=>(o.end||Date.now())>=Date.now()-864e5).length+d.summary.failed+d.summary.cutOff;return n?'<i class="bdg" title="'+n+' in the last 24 h">'+n+'<span class="vh"> issues in the last 24 h</span></i>':''}
 if(t==="ai"){const w=((usage&&usage.models)||[]).find(m=>m.status!=="good");return w?'<i class="bdg dot" style="background:'+DOT[w.status]+'" title="'+QL[w.status]+'"><span class="vh">'+QL[w.status]+'</span></i>':''}
 return "";
}
function render(){
 const d=data;
 const keep=document.activeElement&&document.activeElement.dataset&&document.activeElement.dataset.t;
 $("#root").innerHTML=shell(body(d));
 if(keep){const b=$('[data-t="'+tab+'"]');if(b)b.focus()}
 wire();wireMemes();if(tab==="group"&&!memeList)loadMemes();tickClock();drawMain();drawHeat();drawSparks();drawUptime();drawMsgs();wireRing();
}
function body(d){
 if(tab==="ai")return '<div id="quota">'+quotaCard()+'</div>'+aiCard(d);
 if(tab==="sys")return uptimeCard(d)+'<div class="grid"><div class="s7">'+incidentsCard(d)+'</div><div class="s5 stack">'+botsCard(d)+platformCard(d)+'</div></div><div id="cf">'+cfCard()+'</div>';
 if(tab==="group")return '<div class="grid"><div class="s7">'+heatCard()+'</div><div class="s5">'+commCard(d)+'</div></div>'+crewCard(d)+'<div id="memes">'+memeCard()+'</div>';
 if(tab==="log")return activityCard(d);
 return core(d)+'<div class="grid"><div class="s8 stack">'+perfCard()+'<div id="msgs">'+msgCard()+'</div></div><div class="s4" id="limits">'+limitsCard()+'</div></div>';
}
function greet(){const h=new Date().getHours();return (h<5?"Working late":h<12?"Good morning":h<17?"Good afternoon":"Good evening")+". Here is the fleet."}
function core(d){
 const s=d.summary,inc=s.failed+s.cutOff,rc=ringCells();ring=rc;
 const cnt={good:0,warning:0,serious:0,critical:0,none:0};rc.cells.forEach(c=>cnt[c?c.status:"none"]++);
 const label="Availability over 7 days "+pctf(s.availability7d)+". Last 24 hours of health checks: "+cnt.good+" operational, "+(cnt.warning+cnt.serious)+" degraded, "+cnt.critical+" outage, "+cnt.none+" not recorded.";
 return '<section class="panel status"><div class="rx">'+reactor(s.availability7d,d.status,pctf(s.availability7d),label,rc.cells)+'<p>Outer ring: the last 24 hours of health checks, one segment per 10 minutes.</p></div>'+
  '<div><p class="greet">'+greet()+'</p><div class="head">'+icon(LV[d.status][0],"c-"+d.status)+'<h1>'+HERO[d.status]+'</h1></div>'+
  (d.problems.length?'<ul class="probs">'+d.problems.slice(0,4).map(p=>'<li>'+icon(LV[p.level][0],"c-"+p.level)+'<span>'+esc(p.text)+'</span></li>').join("")+'</ul>':'<p class="muted" style="margin:0 0 12px">Every health check is passing. No incidents in the last 24 hours.</p>')+
  '<p class="small muted">'+s.replies7d+' interactions in the last 7 days</p></div>'+
  '<dl class="figs r3">'+fig("Delivered, 24 h",esc(s.sent+" / "+s.total))+fig("Success rate",pctf(s.successRate))+fig("Median response",secs(s.p50))+fig("p95 response",secs(s.p95))+fig("Incidents, 24 h",inc,inc?"serious":"")+fig("Telegram p95",secs(s.deliveryP95))+'</dl></section>';
}
function wireRing(){
 const svg=$(".status .reactor");if(!svg)return;
 svg.onmousemove=(ev)=>{const i=ev.target.dataset&&ev.target.dataset.s;if(i==null)return hideTip();const c=ring.cells[i],t=ring.from+i*ring.slot;
  showTip(ev,'<b>'+new Date(t).toLocaleString([], {weekday:"short",hour:"2-digit",minute:"2-digit"})+'</b><br>'+(c?LV[c.status][1]+(c.problems&&c.problems.length?'<br>'+c.problems.map(esc).join("<br>"):''):'No check recorded'))};
 svg.onmouseleave=hideTip;
}
function perfCard(){
 return panel("monitoring","Performance",view==="time"?"Response time per interaction, from Telegram receipt to reply delivered.":"Daily interactions and outcomes, last 7 days (IST).",'<div class="chart" id="chart"></div><div id="leg"></div>',
  (view==="time"?'<div class="seg" id="rng" role="group" aria-label="Time range"><button type="button" data-r="24"'+pressed(range===24)+'>24 h</button><button type="button" data-r="168"'+pressed(range===168)+'>7 d</button></div>':'')+
  '<div class="seg" id="view" role="group" aria-label="Chart"><button type="button" data-v="time"'+pressed(view==="time")+'>Latency</button><button type="button" data-v="trend"'+pressed(view==="trend")+'>Volume</button></div>');
}
function meterRow(label,used,limit,pct,fmt,src){
 const lv=pct==null?"":pct>=1?"critical":pct>=.9?"serious":pct>=.7?"warning":"";
 return '<div><div class="mrow"><span>'+label+'</span><span>'+(pct==null?"no limit":pct>0&&pct<.01?"under 1%":Math.round(pct*100)+"%")+'</span></div>'+
  '<div class="mval">'+fmt(used)+(limit!=null?' <small>of '+fmt(limit)+'</small>':'')+'</div>'+
  (limit==null?'':'<div class="meter" role="meter" aria-valuemin="0" aria-valuenow="'+used+'" aria-valuemax="'+limit+'" aria-label="'+esc(label)+'"><i class="'+lv+'" style="width:'+(Math.min(1,pct||0)*100)+'%"></i></div>')+(src?'<div class="src">'+src+'</div>':'')+'</div>';
}
function limitsCard(){
 const c=usage&&usage.cloudflare,ms=(usage&&usage.models)||[],sub="Free-plan use since the daily reset.";
 if(!c&&!ms.length)return panel("speed","Limits today",sub,'<div class="empty">'+icon("hourglass_empty")+'Waiting for the first count.</div>');
 let h='<div class="lim">';
 if(c)h+=c.meters.filter(x=>x.key!=="storage").map(x=>meterRow(CFN[x.key],x.used,x.limit,x.pct,fmtN)).join("");
 const ai=ms.map(m=>{const x=m.meters.find(y=>y.key==="rpd");return x&&x.limit!=null?meterRow(esc(m.model),x.used,x.limit,x.pct,fmtN):""}).join("");
 if(ai)h+='<p class="lh">AI requests today</p>'+ai;
 h+='</div>';
 if(c)h+='<div class="notes"><div>'+icon("restart_alt")+'Cloudflare resets in '+dur(c.resetAt-Date.now())+' (00:00 UTC).</div></div>';
 return panel("speed","Limits today",sub,h,c?chip(c.status,c.status==="critical"?"Limit reached":QL[c.status]):"");
}
function msgCard(){
 const m=usage&&usage.cloudflare&&usage.cloudflare.messages,sub="Text messages the bot has read from the Telegram group.";
 if(!m)return panel("forum","Messages processed",sub,'<div class="empty">'+icon("hourglass_empty")+'Waiting for the first count.</div>');
 return panel("forum","Messages processed",sub,'<div class="split"><div><dl class="figs">'+fig("All time",full(m.total))+fig("Today (UTC)",full(m.today))+fig("Live from the chat",full(m.live))+fig("AI replies sent",full(m.replies))+(m.deepRead?fig("Read for personality",full(m.deepRead)):'')+(m.searchable?fig("Searchable old messages",full(m.searchable)):'')+fig("First learning sample",full(m.imported))+'</dl>'+
  '<div class="notes">'+
  ((m.deepRead||m.searchable)?'<div>'+icon("info")+'The three old-chat counts read the same history in different ways: once for personality, once to search for past events, and a first sample. All time counts each old message once.</div>':'')+
  (m.before?'<div>'+icon("info")+'Counted live since '+esc(usage.cloudflare.since||"today")+'. The '+full(m.before)+' live messages before that are an estimate.</div>':'')+'</div></div>'+
  '<div class="chart" id="msgd"></div></div>');
}
function cfCard(){
 const c=usage&&usage.cloudflare,sub="This bot’s share of the Workers Free plan limits.";
 if(!c)return panel("cloud","Cloudflare usage",sub,'<div class="empty">'+icon("hourglass_empty")+'Waiting for the first count.</div>');
 return panel("cloud","Cloudflare usage",sub,'<div class="mgrid">'+c.meters.map(x=>meterRow(CFN[x.key],x.used,x.limit,x.pct,x.key==="storage"?mb:fmtN)).join("")+'</div>'+
  '<div class="notes"><div>'+icon("schedule")+full(c.crons)+' scheduled runs and '+full(c.web)+' web requests today.</div><div>'+icon("restart_alt")+'Daily limits reset in '+dur(c.resetAt-Date.now())+' (00:00 UTC).</div><div>'+icon("info")+'Counted by the bot itself since '+esc(c.since||"today")+'. Other apps in your Cloudflare account are not included.</div></div>',
  chip(c.status,c.status==="critical"?"Limit reached":QL[c.status]));
}
function drawMsgs(){
 const box=$("#msgd"),m=usage&&usage.cloudflare&&usage.cloudflare.messages;if(!box||!m)return;const W=box.clientWidth||340,H=150,B=20,ph=H-B-6,n=m.daily.length,slot=W/n,bw=Math.min(28,Math.max(3,slot-6)),max=Math.max(1,...m.daily.map(x=>x.n||0));let g="";
 const name=(s)=>new Date(s+"T12:00:00Z").toLocaleDateString([], {month:"short",day:"numeric",timeZone:"UTC"});
 m.daily.forEach((x,i)=>{const X=i*slot+(slot-bw)/2;g+=x.n?bar(X,H-B,bw,Math.max(2,x.n/max*ph),"var(--color-data)"):'<rect x="'+X+'" y="'+(H-B-2)+'" width="'+bw+'" height="2" fill="var(--color-track)"/>';g+='<rect data-i="'+i+'" x="'+(i*slot)+'" y="0" width="'+slot+'" height="'+H+'" fill="transparent"/>'});
 g+='<line class="base" x1="0" x2="'+W+'" y1="'+(H-B)+'" y2="'+(H-B)+'"/><text class="ax" x="0" y="'+(H-4)+'">'+name(m.daily[0].day)+'</text><text class="ax end" x="'+W+'" y="'+(H-4)+'">'+(m.daily.some(x=>x.n)?'today, peak '+full(max)+' a day':'today, nothing counted yet')+'</text>';
 box.innerHTML='<svg viewBox="0 0 '+W+' '+H+'" height="'+H+'" role="img" aria-label="Messages read per day, last 14 days">'+g+'</svg>';
 const svg=box.querySelector("svg");svg.onmousemove=(ev)=>{const i=ev.target.dataset&&ev.target.dataset.i;if(i==null)return hideTip();const x=m.daily[i];showTip(ev,'<b>'+name(x.day)+'</b><br>'+(x.n==null?"Not counted yet":full(x.n)+" message"+(x.n===1?"":"s")))};svg.onmouseleave=hideTip;
}
function botsCard(d){
 return panel("smart_toy","Bot fleet","Telegram connection and message queue for each bot.",'<div class="rows">'+d.bots.map(b=>{
  if(!b.ok)return '<div class="item">'+icon("error","c-critical")+'<div class="t"><b>Unreachable bot</b>'+meta(esc(b.error))+'</div>'+chip("critical","Down")+'</div>';
  let lv="good",tx="Healthy";
  if(b.mode==="webhook"&&b.pending>5){lv="serious";tx=b.pending+" queued"}else if(b.mode==="webhook"&&b.lastError&&b.lastErrorAgoMin<60){lv="serious";tx="Delivery error"}else if(b.mode==="polling"&&b.pending>0){lv="warning";tx=b.pending+" unread"}
  return '<div class="item">'+icon("smart_toy")+'<div class="t"><b>@'+esc(b.username)+'</b>'+meta(b.mode==="webhook"?"Webhook on Cloudflare":"Polling from a local client",b.pending+" queued",b.lastError?"Last error "+b.lastErrorAgoMin+" min ago":"")+'</div>'+chip(lv,tx)+'</div>';
 }).join("")+'</div>');
}
function platformCard(d){
 const b=d.birthday,a=d.alerts||{};
 const line=(ic,title,sub,c)=>'<div class="item">'+icon(ic)+'<div class="t"><b>'+title+'</b>'+sub+'</div>'+c+'</div>';
 return panel("dns","Platform services","Database, scheduled jobs and alerts.",'<div class="rows">'+
  line("database","Cloudflare D1 database",meta(d.db.ok?"Query latency "+secs(d.db.ms):esc(d.db.error)),d.db.ok?chip("good","Online"):chip("critical","Offline"))+
  line("cake","Birthday scheduler",meta("Daily at 00:00 IST",b?"Last run "+ago(b.ts):"Awaiting first run",b&&b.note?esc(b.note):""),b?chip(ST[b.state][0],b.state==="sent"?"Completed":ST[b.state][1]):chip("good","Scheduled"))+
  line("notifications_active","Telegram alerts",a.enabled?meta("Checks every 10 min","DMs you when the status changes",a.lastSentAt?"Last alert "+ago(a.lastSentAt):""):meta("Off. Set the ALERT_CHAT_ID secret to turn alerts on."),a.enabled?chip(a.level==="good"?"good":a.level,a.level==="good"?"Armed":"Alerting"):chip("warning","Disabled"))+
  '</div>'+(a.enabled?'<button type="button" class="btn" id="test" style="margin-top:16px">'+icon("send")+'Send test alert</button>':''));
}
function quotaCard(){
 const u=usage,live='<span class="small muted">'+(auto?'Live, updated ':'Paused, last update ')+(usageAt?new Date(usageAt).toLocaleTimeString():'never')+'</span>';
 const head='<div class="sect"><div><h2>AI quota and usage</h2><p>Free-tier use per model against its rate limits. Updates every 15 s while Live is on.</p></div>'+live+'</div>';
 if(!u||!u.models||!u.models.length)return head+'<section class="panel"><div class="empty">'+icon("hourglass_empty")+(u&&u.error?esc(u.error):'No AI models configured.')+'</div></section>';
 return head+'<div class="grid">'+u.models.map((m,mi)=>{
  const foot=[];
  if(m.live&&m.live.at)foot.push(icon("sensors")+'<span>Provider report '+ago(m.live.at)+(m.live.remainingRequests!=null?', '+fmtN(m.live.remainingRequests)+' requests left':'')+(m.live.remainingTokens!=null?', '+fmtN(m.live.remainingTokens)+' tokens a minute left':'')+'.</span>');
  foot.push(icon("restart_alt")+'<span>'+(m.resetAt?'Daily quota resets in '+dur(m.resetAt-Date.now())+' (midnight US Pacific).':esc(m.resetNote))+'</span>');
  if(m.last429)foot.push(icon("block","c-critical")+'<span>Last rate-limit error '+ago(m.last429)+'.</span>');
  const sub=meta(m.provider==="gemini"?"Google Gemini":"Groq",mi?"Backup "+mi:"Primary",m.calls24h+" calls in 24 h",fmtN(m.tokens24h)+" tokens",m.failed24h?m.failed24h+" failed":"");
  return '<div class="s'+(u.models.length>2?4:6)+'">'+panel(mi?"swap_horiz":"bolt",esc(m.model),sub,
   '<div class="mgrid">'+m.meters.filter(x=>x.limit!=null||x.used).map(x=>meterRow(MN[x.key],x.used,x.limit,x.pct,fmtN,x.limit==null?"No daily token cap published":esc(SRC[x.source]||""))).join("")+'</div>'+
   '<div class="chart spark" data-m="'+mi+'" style="margin-top:16px"></div><div class="notes">'+foot.map(f=>'<div>'+f+'</div>').join("")+'</div>',chip(m.status,QL[m.status]))+'</div>'}).join("")+'</div>';
}
function aiCard(d){
 const s=d.summary,tot=Object.values(s.byModel).reduce((a,b)=>a+b,0),short=(m)=>esc(m.split("/").slice(1).join("/"));
 return panel("psychology","Failover chain","The order models are tried in, each one's share of replies, and a live check.",'<div class="chain" aria-label="Model order">'+
  d.models.map((m,i)=>(i?icon("arrow_forward"):'')+'<span class="chip">'+short(m)+'</span>').join("")+'</div>'+
  (tot?'<div class="lim">'+Object.entries(s.byModel).sort((a,b)=>b[1]-a[1]).map(([m,n])=>'<div><div class="mrow"><span>'+short(m)+'</span><span>'+n+' replies, '+Math.round(n/tot*100)+'%</span></div><div class="meter"><i style="width:'+(n/tot*100)+'%"></i></div></div>').join("")+'</div>':'<div class="empty">'+icon("hourglass_empty")+'No replies in the last 24 hours.</div>')+
  '<p class="small muted" style="margin:16px 0">'+s.fallbacks+' failover'+(s.fallbacks===1?"":"s")+' to a backup model in the last 24 h.</p>'+
  (d.ai?'<div class="rows" style="margin-bottom:16px">'+d.ai.map(a=>'<div class="item"><span class="num small" style="flex:1">'+esc(a.model)+'</span>'+(a.ok?chip("good",secs(a.ms)):chip("critical",a.status===429?"Rate limited":a.error==="timeout"?"Timed out":"Error"))+'</div>').join("")+'</div>':'')+
  '<button type="button" class="btn" id="probe">'+icon("bolt")+'Run live probe</button>');
}
function uptimeCard(d){
 const u=d.uptime,tools='<div class="seg" id="urng" role="group" aria-label="Time range"><button type="button" data-r="24"'+pressed(upRange===24)+'>24 h</button><button type="button" data-r="168"'+pressed(upRange===168)+'>7 d</button></div>';
 const sub="A health check every 10 minutes: bots reachable, webhook delivery, database and AI quota.";
 if(!u||u.error||!u.checks.length)return panel("timeline","Uptime",sub,'<div class="empty">'+icon("hourglass_empty")+(u&&u.error?esc(u.error):'Collecting data: the first check runs within 10 minutes of a deploy.')+'</div>',tools);
 const out24=u.outages.filter(o=>(o.end||Date.now())>=Date.now()-864e5).length;
 return panel("timeline","Uptime",sub,'<div class="chart" id="upt"></div><div class="legend"><span><i style="background:var(--good)"></i>Operational</span><span><i style="background:var(--warning)"></i>Degraded</span><span><i style="background:var(--serious)"></i>Needs attention</span><span><i style="background:var(--critical)"></i>Outage</span><span><i style="background:var(--h0);outline:1px solid var(--color-rule-strong)"></i>No check recorded</span></div>'+
  '<dl class="figs r3" style="margin-top:16px">'+fig("Uptime, last 24 h",pctf(u.uptime24h))+fig("Uptime, last 7 days",pctf(u.uptime7d))+fig("Outages, last 24 h",out24,out24?"serious":"")+'</dl>',tools);
}
function incidentsCard(d){
 const outs=(d.uptime&&d.uptime.outages)||[];
 const when=(t)=>new Date(t).toLocaleString([], {weekday:"short",month:"short",day:"numeric",hour:"2-digit",minute:"2-digit"});
 const outHtml=outs.map(o=>'<div class="item">'+chip(o.level,o.end?(o.level==="critical"?"Outage":"Degraded"):"Ongoing")+'<div class="t"><b>'+when(o.start)+(o.end?' to '+new Date(o.end).toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"}):'')+'</b>'+meta(o.end?"Lasted "+dur(o.end-o.start):"Ongoing for "+dur(Date.now()-o.start),esc(o.reasons.join("; ")||"Health check failed"),o.alerted?"Alert sent":"")+'</div></div>').join("");
 const repHtml=d.incidents.map(i=>'<div class="item">'+chip(ST[i.state][0],ST[i.state][1])+'<div class="t"><b>'+esc(i.kind)+', '+new Date(i.ts).toLocaleString([], {weekday:"short",hour:"2-digit",minute:"2-digit"})+'</b>'+meta(esc(i.note||(i.state==="cut_off"?"Platform time limit reached before the reply was sent":"No reason recorded")))+'</div></div>').join("");
 return panel("report","Incident log","Outages from health checks, and failed or interrupted interactions, last 7 days.",
  outs.length||d.incidents.length?'<div class="rows">'+outHtml+repHtml+'</div>':'<div class="empty">'+icon("task_alt")+'No incidents in the last 7 days.</div>');
}
function heatCard(){return panel("calendar_view_week","Engagement","Interactions by weekday and hour, last 7 days (IST).",'<div class="chart" id="heat"></div>')}
function commCard(d){
 const c=d.community;
 if(!c||c.error)return panel("groups","Community","",'<div class="empty">'+icon("error")+esc(c?c.error:"Database unavailable")+'</div>');
 const nb=c.nextBirthday;
 return panel("groups","Community","Member profiles and conversation memory.",'<dl class="figs r2">'+fig("Profiles",c.members)+fig("Nicknames set",c.nicknames)+fig("Birthdays on file",c.birthdays)+fig("Messages in memory",c.memoryMessages)+'</dl>'+
  '<div class="item" style="margin-top:16px;padding-top:0">'+icon("cake")+'<div class="t">'+
  (nb?'<b>'+esc(nb.name)+'</b>'+meta("Next birthday, "+esc(nb.date),nb.inDays===0?"Today":"In "+nb.inDays+" day"+(nb.inDays===1?"":"s")):'<b>No birthdays yet</b>'+meta("Members add theirs with /birthday DD-MM"))+'</div></div>');
}
function memeCard(){
 const L=memeList,n=L?L.added:0,b=L?L.builtIn:0;
 const tools=L?'<span class="chip">'+icon("inventory_2")+b+' built in</span><span class="chip">'+icon("group")+n+' added</span>':'';
 const sub="Paste memes, one per line. AI fills in the movie, language and moods. Saved memes work at once, no deploy. Friends can also add them in Telegram with /meme.";
 const prev=memePrev&&memePrev.length;
 let h='<label class="vh" for="mtxt">Memes to add, one per line</label><textarea id="mtxt" class="mtxt" rows="5" placeholder="Thaggedhe Le - when someone refuses to back down&#10;Kurchi Madathapetti&#10;This is fine - pretending everything is ok">'+esc(memeDraft)+'</textarea>'+
  '<div class="tools" style="margin:12px 0 4px"><button type="button" class="btn'+(prev?" sec":"")+'" id="mtag"'+(memeBusy?' disabled':'')+'>'+icon("auto_awesome")+(memeBusy==="tag"?'Tagging…':'Auto-tag with AI')+'</button><span class="small muted">Up to 50 at a time. Add " - when to use it" if you like.</span></div>';
 if(prev){
  h+='<div class="scroll" style="max-height:420px;margin-top:16px"><table><thead><tr><th>Meme</th><th>Source</th><th>Language</th><th>Moods</th><th>When to use</th><th><span class="vh">Remove</span></th></tr></thead><tbody>'+
   memePrev.map((m,i)=>'<tr><td><b>'+esc(m.line)+'</b>'+(m.tagged?'':'<div class="small c-warning">AI unavailable, keyword guess</div>')+'</td><td>'+esc(m.source)+'</td><td class="tm">'+esc(m.lang)+'</td><td>'+m.moods.map(x=>'<span class="mood">'+esc(x)+'</span>').join(" ")+'</td><td class="muted">'+esc(m.when)+'</td><td><button type="button" class="ib" data-mx="'+i+'" title="Remove" aria-label="Remove this meme">'+icon("close")+'</button></td></tr>').join("")+'</tbody></table></div>'+
   '<div class="tools" style="margin-top:12px"><button type="button" class="btn" id="msave"'+(memeBusy?' disabled':'')+'>'+icon("save")+(memeBusy==="save"?'Saving…':'Save '+memePrev.length+' meme'+(memePrev.length===1?'':'s'))+'</button><button type="button" class="btn sec" id="mclear">Discard</button></div>';
 }
 const items=(L&&L.items)||[];
 h+='<h3 class="mh">Recently added</h3>'+(items.length?'<div class="scroll" style="max-height:360px"><table><thead><tr><th>Meme</th><th>Moods</th><th>Added by</th><th class="n">When</th><th><span class="vh">Delete</span></th></tr></thead><tbody>'+
  items.slice(0,100).map(m=>'<tr><td>'+esc(m.line)+meta(esc(m.source||""),esc(m.lang))+'</td><td>'+String(m.moods).split(" ").map(x=>'<span class="mood">'+esc(x)+'</span>').join(" ")+'</td><td>'+esc(m.added_by_name||"dashboard")+'</td><td class="n tm">'+ago(m.ts)+'</td><td><button type="button" class="ib" data-md="'+m.id+'" title="Delete" aria-label="Delete meme">'+icon("delete")+'</button></td></tr>').join("")+'</tbody></table></div>'
  :'<div class="empty">'+icon("hourglass_empty")+(L?'None yet. Paste some above, or use /meme in the group.':'Loading the meme bank…')+'</div>');
 return panel("theater_comedy","Meme bank",sub,h,tools);
}
function renderMemes(){const box=$("#memes");if(!box)return;box.innerHTML=memeCard();wireMemes()}
function wireMemes(){
 const t=$("#mtxt");if(t)t.oninput=()=>{memeDraft=t.value};
 on("mtag",async()=>{if(!memeDraft.trim())return snack("Paste at least one meme first");memeBusy="tag";renderMemes();
  const r=await api("/api/memes/tag",{method:"POST",headers:{authorization:"Bearer "+key,"content-type":"application/json"},body:JSON.stringify({text:memeDraft})});
  const j=r&&await r.json().catch(()=>null);memeBusy=null;
  if(!j||j.error){snack("Tagging failed: "+((j&&j.error)||"no response"));return renderMemes()}
  memePrev=j.items;renderMemes();snack("Tagged "+j.items.length+". Check them, then save.")});
 on("mclear",()=>{memePrev=null;renderMemes()});
 on("msave",async()=>{memeBusy="save";renderMemes();
  const r=await api("/api/memes",{method:"POST",headers:{authorization:"Bearer "+key,"content-type":"application/json"},body:JSON.stringify({items:memePrev})});
  const j=r&&await r.json().catch(()=>null);memeBusy=null;
  if(!j||j.error){snack("Save failed: "+((j&&j.error)||"no response"));return renderMemes()}
  memePrev=null;memeDraft="";snack("Saved "+j.added+" meme"+(j.added===1?"":"s")+(j.skipped.length?", "+j.skipped.length+" already known":""));await loadMemes()});
 document.querySelectorAll("[data-mx]").forEach(b=>b.onclick=()=>{memePrev.splice(+b.dataset.mx,1);if(!memePrev.length)memePrev=null;renderMemes()});
 document.querySelectorAll("[data-md]").forEach(b=>b.onclick=async()=>{if(!confirm("Delete this meme from the bank?"))return;
  const r=await api("/api/memes?id="+b.dataset.md,{method:"DELETE"});const j=r&&await r.json().catch(()=>null);snack(j&&j.removed?"Meme deleted":"Delete failed");await loadMemes()});
}
async function loadMemes(){const r=await api("/api/memes");const j=r&&r.ok&&await r.json().catch(()=>null);if(j&&!j.error)memeList=j;else if(!memeList)memeList={added:0,builtIn:0,items:[]};renderMemes()}
function crewCard(d){
 const c=d.community,all=(c&&c.people)||[];
 const sub="Nicknames and birthdays members set with /nick and /birthday.";
 if(!all.length)return panel("badge","Members",sub,'<div class="empty">'+icon("group_add")+'No members yet. They appear once someone uses /nick or /birthday.</div>');
 const soon=all.filter(p=>p.inDays!=null).slice(0,4);
 const when=(n)=>n===0?icon("cake")+'Today':n===1?'Tomorrow':'In '+n+' days';
 const strip=soon.length?'<div class="soon" aria-label="Next birthdays">'+soon.map(p=>'<div class="'+(p.inDays===0?"today":"")+'"><div class="cd">'+when(p.inDays)+'</div><b>'+esc(p.nickname||p.name)+'</b>'+meta(esc(p.birthday),p.nickname?esc(p.name):"")+'</div>').join("")+'</div>':'';
 const rows=all.filter(p=>crewF==="all"||(crewF==="bday"?p.birthday:p.nickname));
 const tools=[["all","All, "+all.length],["bday","Birthdays, "+all.filter(p=>p.birthday).length],["nick","Nicknames, "+all.filter(p=>p.nickname).length]].map(([v,l])=>'<button type="button" class="fchip" data-cf="'+v+'"'+pressed(crewF===v)+'>'+l+'</button>').join("");
 return panel("badge","Members",sub,strip+'<div class="scroll" id="crew" style="max-height:380px"><table><thead><tr><th>Member</th><th>Nickname</th><th>Birthday</th><th class="n">Next birthday</th></tr></thead><tbody>'+
  rows.map(p=>'<tr><td>'+esc(p.name)+'</td><td>'+(p.nickname?'<span class="nick">'+esc(p.nickname)+'</span>':'<span class="muted">–</span>')+'</td><td class="tm">'+(p.birthday?esc(p.birthday):'<span class="muted">–</span>')+'</td><td class="n">'+(p.inDays==null?'<span class="muted">–</span>':p.inDays===0?'<b>Today</b>':p.inDays===1?'Tomorrow':'In '+p.inDays+' days')+'</td></tr>').join("")+
  '</tbody></table>'+(rows.length?'':'<div class="empty">'+icon("inbox")+'Nobody here for this filter.</div>')+'</div>',tools);
}
function activityCard(d){
 const rows=d.recent.filter(e=>filter==="all"||(filter==="ok"?e.state==="sent":e.state!=="sent"));
 return panel("list_alt","Activity log","Latest interactions with their timing. Message text is never stored.",
  '<div class="scroll" style="max-height:640px"><table><thead><tr><th>Time</th><th>Type</th><th>Outcome</th><th class="n">Total</th><th class="n">AI</th><th class="n">Telegram</th><th>Model and detail</th></tr></thead><tbody>'+
  rows.slice(0,100).map(e=>'<tr><td class="tm">'+new Date(e.ts).toLocaleString([], {month:"short",day:"numeric",hour:"2-digit",minute:"2-digit"})+'</td><td>'+esc(e.kind)+'</td><td>'+chip(ST[e.state][0],ST[e.state][1])+'</td><td class="n">'+secs(e.totalMs)+'</td><td class="n">'+secs(e.llmMs)+'</td><td class="n">'+secs(e.deliveryMs)+'</td><td>'+esc(e.model||"")+(e.fallback?'<div class="muted">Failover after '+esc(e.fallback)+'</div>':'')+(e.note?'<div class="muted">'+esc(e.note)+'</div>':'')+'</td></tr>').join("")+
  '</tbody></table>'+(rows.length?'':'<div class="empty">'+icon("inbox")+'Nothing to show for this filter.</div>')+'</div>',
  '<div class="seg" role="group" aria-label="Filter">'+[["all","All"],["ok","Delivered"],["bad","Issues"]].map(([v,l])=>'<button type="button" data-f="'+v+'"'+pressed(filter===v)+'>'+l+'</button>').join("")+'</div>'+
  '<button type="button" class="btn sec" id="exp">'+icon("download")+'Export CSV</button>');
}
const on=(id,fn)=>{const e=$("#"+id);if(e)e.onclick=fn};
function go(t){tab=pick(t);localStorage.setItem("hbTab",tab);history.replaceState(null,"","#"+tab);render();scrollTo(0,0)}
function wire(){
 on("ref",()=>{load();snack("Refreshed")});
 on("out",()=>{localStorage.removeItem("botHealthKey");key="";data=null;login()});
 on("thm",()=>{const t=theme()==="dark"?"light":"dark";localStorage.setItem("hbTheme",t);document.documentElement.dataset.theme=t;render()});
 $("#auto").onchange=(e)=>{auto=e.target.checked;localStorage.setItem("hbAuto",auto?"1":"0");snack(auto?"Live updates on":"Live updates paused");render()};
 on("exp",exportCsv);
 on("probe",async(e)=>{const b=e.currentTarget;b.disabled=true;b.lastChild.textContent="Probing…";await load(true);snack("Live probe complete")});
 const t=$("#test");if(t)t.onclick=async()=>{t.disabled=true;const r=await api("/api/alert-test",{method:"POST"});const j=r&&await r.json().catch(()=>null);snack(j&&j.ok?"Test alert sent to Telegram":"Alert failed: "+(j&&j.error||"no response"));t.disabled=false};
 const tabs=[...document.querySelectorAll("[data-t]")];
 tabs.forEach((b,i)=>{b.onclick=()=>go(b.dataset.t);b.onkeydown=(e)=>{const k={ArrowRight:1,ArrowLeft:-1}[e.key];if(e.key==="Home"||e.key==="End"){e.preventDefault();go(tabs[e.key==="Home"?0:tabs.length-1].dataset.t);$('[data-t="'+tab+'"]').focus()}else if(k){e.preventDefault();go(tabs[(i+k+tabs.length)%tabs.length].dataset.t);$('[data-t="'+tab+'"]').focus()}}});
 document.querySelectorAll("#view button").forEach(b=>b.onclick=()=>{view=b.dataset.v;render()});
 document.querySelectorAll("#rng button").forEach(b=>b.onclick=()=>{range=+b.dataset.r;render()});
 document.querySelectorAll("#urng button").forEach(b=>b.onclick=()=>{upRange=+b.dataset.r;render()});
 document.querySelectorAll("[data-f]").forEach(b=>b.onclick=()=>{filter=b.dataset.f;render()});
 document.querySelectorAll("[data-cf]").forEach(b=>b.onclick=()=>{crewF=b.dataset.cf;render()});
}
function tickClock(){const c=$("#clk");if(c)c.textContent=new Date().toLocaleTimeString("en-GB",{timeZone:"Asia/Kolkata",hour12:false})+" IST"}
function exportCsv(){
 const cols=["time","type","outcome","total_ms","ai_ms","telegram_ms","model","failover","note"];
 const q=(v)=>'"'+String(v==null?"":v).replace(/"/g,'""')+'"';
 const lines=[cols.join(",")].concat(data.recent.map(e=>[new Date(e.ts).toISOString(),e.kind,e.state,e.totalMs,e.llmMs,e.deliveryMs,e.model,e.fallback,e.note].map(q).join(",")));
 const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([lines.join("\\n")],{type:"text/csv"}));a.download="hunts-bots-activity.csv";a.click();snack("Exported "+data.recent.length+" rows");
}
const tip=$("#tip");
function showTip(ev,html){tip.innerHTML=html;tip.style.display="block";const w=tip.offsetWidth;tip.style.left=Math.min(ev.clientX+14,innerWidth-w-8)+"px";tip.style.top=(ev.clientY+14)+"px"}
function hideTip(){tip.style.display="none"}
function axis(W,L,R,T,ph,max,step,fmt){let g="";for(let v=0;v<=max+1e-9;v+=step){const y=T+ph-(v/max)*ph;g+='<line class="gl" x1="'+L+'" x2="'+(W-R)+'" y1="'+y+'" y2="'+y+'"/><text class="ax end" x="'+(L-8)+'" y="'+(y+4)+'">'+fmt(v)+'</text>'}return g}
function bar(x,y0,w,h,fill){const r=Math.min(2,w/2,h);return '<path d="M'+x+','+y0+' V'+(y0-h+r)+' q0,-'+r+' '+r+',-'+r+' H'+(x+w-r)+' q'+r+',0 '+r+','+r+' V'+y0+' Z" fill="'+fill+'"/>'}
// Failed replies are drawn as a cross, cut-off ones as a triangle (shapes, so colour is never the only cue).
const cross=(cx,cy,c)=>'<path d="M'+(cx-5)+','+(cy-5)+' L'+(cx+5)+','+(cy+5)+' M'+(cx+5)+','+(cy-5)+' L'+(cx-5)+','+(cy+5)+'" stroke="'+c+'" stroke-width="2.2"/>';
const tri=(cx,cy,c)=>'<path d="M'+cx+','+(cy-6)+' L'+(cx+6)+','+(cy+5)+' L'+(cx-6)+','+(cy+5)+' Z" fill="'+c+'"/>';
function drawMain(){
 const box=$("#chart"),leg=$("#leg");if(!box)return;const W=box.clientWidth||900,H=260,L=52,R=8,T=12,B=28,pw=W-L-R,ph=H-T-B;let g="";
 if(view==="time"){
  const pts=data.recent.filter(e=>e.ts>=Date.now()-range*3600e3&&e.kind!=="birthday_run").reverse();
  leg.innerHTML=pts.length?'<div class="legend"><span><i style="background:var(--color-data)"></i>Delivered</span><span>'+'<svg width="12" height="12" viewBox="-6 -6 12 12" style="display:inline;vertical-align:-1px;margin-right:6px">'+cross(0,0,"var(--critical)")+'</svg>Failed</span><span><svg width="12" height="12" viewBox="-6 -6 12 12" style="display:inline;vertical-align:-1px;margin-right:6px">'+tri(0,0,"var(--serious)")+'</svg>Cut off</span></div>':'';
  if(!pts.length){box.innerHTML='<div class="empty">'+icon("hourglass_empty")+'No interactions in this period yet. Try the 7 d range.</div>';return}
  const max=Math.max(5000,...pts.map(e=>e.totalMs||0))*1.12;const step=[1000,2000,5000,10000,15000,30000,60000].find(s=>max/s<=5)||60000;
  g+=axis(W,L,R,T,ph,max,step,(v)=>v?secs(v):"0");const slot=pw/pts.length,bw=Math.max(3,Math.min(18,slot-4)),y0=T+ph;
  pts.forEach((e,i)=>{const cx=L+(i+.5)*slot;if(e.state==="sent"||e.state==="running"){const h=Math.max(2,((e.totalMs||0)/max)*ph);g+=bar(cx-bw/2,y0,bw,h,"var(--color-data)")}
   else g+=e.state==="failed"?cross(cx,y0-9,"var(--critical)"):tri(cx,y0-9,"var(--serious)");
   g+='<rect data-i="'+i+'" x="'+(cx-Math.max(bw,12)/2)+'" y="'+T+'" width="'+Math.max(bw,12)+'" height="'+ph+'" fill="transparent"/>'});
  const n=Math.min(Math.max(2,Math.floor(pw/110)),6,pts.length);for(let k=0;k<n;k++){const i=Math.round(k*(pts.length-1)/Math.max(1,n-1));g+='<text class="ax mid" x="'+(L+(i+.5)*slot)+'" y="'+(H-8)+'">'+new Date(pts[i].ts).toLocaleString([], range>24?{month:"short",day:"numeric"}:{hour:"2-digit",minute:"2-digit"})+'</text>'}
  g+='<line class="base" x1="'+L+'" x2="'+(W-R)+'" y1="'+y0+'" y2="'+y0+'"/>';
  box.innerHTML='<svg viewBox="0 0 '+W+' '+H+'" height="'+H+'" role="img" aria-label="Response time per interaction">'+g+'</svg>';
  box.querySelector("svg").onmousemove=(ev)=>{const i=ev.target.dataset&&ev.target.dataset.i;if(i==null)return hideTip();const e=pts[i];showTip(ev,'<b>'+new Date(e.ts).toLocaleString()+'</b><br>'+esc(e.kind)+', '+ST[e.state][1].toLowerCase()+'<br>Total '+secs(e.totalMs)+', AI '+secs(e.llmMs)+', Telegram '+secs(e.deliveryMs)+(e.model?'<br>'+esc(e.model):''))};
 } else {
  const days=data.daily;const tot=days.map(x=>x.sent+x.failed+x.cutOff);const max=Math.max(4,...tot)*1.15;const st=[1,2,5,10,20,50,100,200,500].find(s=>max/s<=5)||1000;
  g+=axis(W,L,R,T,ph,max,st,(v)=>String(Math.round(v)));const slot=pw/days.length,bw=Math.min(48,slot*.5),y0=T+ph;
  days.forEach((x,i)=>{const cx=L+(i+.5)*slot;let y=y0;const segs=[["sent","var(--color-data)"],["failed","var(--critical)"],["cutOff","var(--serious)"]].filter(([k])=>x[k]>0);
   segs.forEach(([k,c],j)=>{const h=Math.max(3,(x[k]/max)*ph);g+=j===segs.length-1?bar(cx-bw/2,y,bw,h,c):'<rect x="'+(cx-bw/2)+'" y="'+(y-h+2)+'" width="'+bw+'" height="'+(h-2)+'" fill="'+c+'"/>';y-=h});
   g+='<text class="ax mid" x="'+cx+'" y="'+(H-8)+'">'+new Date(x.date+"T00:00:00").toLocaleDateString([], {weekday:"short",day:"numeric"})+'</text>';
   if(tot[i])g+='<text class="ax mid" x="'+cx+'" y="'+(y-6)+'" style="fill:var(--color-ink)">'+tot[i]+'</text>';
   g+='<rect data-i="'+i+'" x="'+(cx-slot/2)+'" y="'+T+'" width="'+slot+'" height="'+ph+'" fill="transparent"/>'});
  g+='<line class="base" x1="'+L+'" x2="'+(W-R)+'" y1="'+y0+'" y2="'+y0+'"/>';
  box.innerHTML='<svg viewBox="0 0 '+W+' '+H+'" height="'+H+'" role="img" aria-label="Daily interactions by outcome">'+g+'</svg>';
  leg.innerHTML='<div class="legend"><span><i style="background:var(--color-data)"></i>Delivered</span><span><i style="background:var(--critical)"></i>Failed</span><span><i style="background:var(--serious)"></i>Cut off</span></div>';
  box.querySelector("svg").onmousemove=(ev)=>{const i=ev.target.dataset&&ev.target.dataset.i;if(i==null)return hideTip();const x=days[i];showTip(ev,'<b>'+new Date(x.date+"T00:00:00").toLocaleDateString([], {weekday:"long",month:"short",day:"numeric"})+'</b><br>Delivered '+x.sent+', failed '+x.failed+', cut off '+x.cutOff)};
 }
 box.querySelector("svg").onmouseleave=hideTip;
}
function drawHeat(){
 const box=$("#heat");if(!box)return;const W=box.clientWidth||500,L=36,T=4,R=4,cw=(W-L-R)/24,ch=Math.max(16,Math.min(26,cw*1.1)),H=T+ch*7+22;const days=["Mon","Tue","Wed","Thu","Fri","Sat","Sun"];
 const max=Math.max(1,...data.heat.flat());const lvl=(v)=>v===0?0:Math.min(6,1+Math.floor((v/max)*5.999));let g="";
 data.heat.forEach((row,d)=>{g+='<text class="ax end" x="'+(L-6)+'" y="'+(T+d*ch+ch/2+4)+'">'+days[d]+'</text>';
  row.forEach((v,h)=>{g+='<rect data-d="'+d+'" data-h="'+h+'" x="'+(L+h*cw+1)+'" y="'+(T+d*ch+1)+'" width="'+(cw-2)+'" height="'+(ch-2)+'" fill="var(--h'+lvl(v)+')"/>'})});
 [0,6,12,18,23].forEach(h=>g+='<text class="ax mid" x="'+(L+h*cw+cw/2)+'" y="'+(H-6)+'">'+(h===0?"12a":h<12?h+"a":h===12?"12p":(h-12)+"p")+'</text>');
 box.innerHTML='<svg viewBox="0 0 '+W+' '+H+'" height="'+H+'" role="img" aria-label="Interactions by weekday and hour">'+g+'</svg><div class="legend"><span>Fewer</span>'+[0,1,2,3,4,5,6].map(i=>'<i style="background:var(--h'+i+');margin:0"></i>').join(" ")+'<span>More</span><span style="margin-left:auto">Busiest hour: '+max+' interactions</span></div>';
 const svg=box.querySelector("svg");svg.onmousemove=(ev)=>{const t=ev.target.dataset;if(!t||t.d==null)return hideTip();const v=data.heat[t.d][t.h];showTip(ev,'<b>'+days[t.d]+' '+String(t.h).padStart(2,"0")+':00 IST</b><br>'+v+' interaction'+(v===1?"":"s"))};svg.onmouseleave=hideTip;
}
function drawSparks(){
 if(!usage||!usage.models)return;
 document.querySelectorAll(".spark").forEach(box=>{const m=usage.models[box.dataset.m];if(!m)return;const W=box.clientWidth||340,H=64,B=16,ph=H-B-2,slot=W/24,bw=Math.max(2,slot-3),max=Math.max(1,...m.hourly);let g="";
  m.hourly.forEach((v,i)=>{const x=i*slot+1;g+=v?bar(x,H-B,bw,Math.max(2,v/max*ph),"var(--color-data)"):'<rect x="'+x+'" y="'+(H-B-2)+'" width="'+bw+'" height="2" fill="var(--color-track)"/>';g+='<rect data-i="'+i+'" x="'+(i*slot)+'" y="0" width="'+slot+'" height="'+H+'" fill="transparent"/>'});
  g+='<text class="ax" x="0" y="'+(H-2)+'">24 h ago</text><text class="ax end" x="'+W+'" y="'+(H-2)+'">now, peak '+max+' an hour</text>';
  box.innerHTML='<svg viewBox="0 0 '+W+' '+H+'" height="'+H+'" role="img" aria-label="Calls per hour, last 24 hours">'+g+'</svg>';
  const svg=box.querySelector("svg");svg.onmousemove=(ev)=>{const i=ev.target.dataset&&ev.target.dataset.i;if(i==null)return hideTip();const t0=usage.windowStart+i*3600e3;showTip(ev,'<b>'+new Date(t0).toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"})+' to '+new Date(t0+3600e3).toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"})+'</b><br>'+m.hourly[i]+' call'+(m.hourly[i]===1?"":"s")+' to '+esc(m.model))};svg.onmouseleave=hideTip});
}
function drawUptime(){
 const box=$("#upt");if(!box||!data.uptime)return;const now=Date.now(),span=upRange*3600e3,from=now-span,slot=10*60e3,n=Math.round(span/slot);
 const W=box.clientWidth||900,H=64,B=18,cw=W/n,cells=Array(n).fill(null),rk={good:0,warning:1,serious:2,critical:3};
 for(const c of data.uptime.checks){if(c.ts<from)continue;const i=Math.min(n-1,Math.floor((c.ts-from)/slot));if(!cells[i]||rk[c.status]>rk[cells[i].status])cells[i]=c}
 let g="";cells.forEach((c,i)=>{g+='<rect data-i="'+i+'" x="'+(i*cw)+'" y="2" width="'+Math.max(1,cw-(cw>4?1:0))+'" height="'+(H-B-4)+'" fill="'+(c?DOT[c.status]:"var(--h0)")+'"/>'});
 const step=upRange===24?6*3600e3:864e5;for(let tt=from;tt<=now+1;tt+=step){const x=(tt-from)/span*W;g+='<text class="ax'+(x<20?"":x>W-20?" end":" mid")+'" x="'+Math.min(W-2,Math.max(2,x))+'" y="'+(H-2)+'">'+(tt>=now-6e4?"now":new Date(tt).toLocaleString([], upRange===24?{hour:"2-digit",minute:"2-digit"}:{weekday:"short",day:"numeric"}))+'</text>'}
 box.innerHTML='<svg viewBox="0 0 '+W+' '+H+'" height="'+H+'" role="img" aria-label="Health check results over time">'+g+'</svg>';
 const svg=box.querySelector("svg");svg.onmousemove=(ev)=>{const i=ev.target.dataset&&ev.target.dataset.i;if(i==null)return hideTip();const c=cells[i];showTip(ev,'<b>'+new Date(c?c.ts:from+i*slot).toLocaleString([], {weekday:"short",hour:"2-digit",minute:"2-digit"})+'</b><br>'+(c?LV[c.status][1]+(c.problems.length?'<br>'+c.problems.map(esc).join("<br>"):''):'No check recorded'))};svg.onmouseleave=hideTip;
}
async function loadUsage(){
 if(!key||!data)return;const r=await api("/api/usage");if(!r||!r.ok)return;const u=await r.json().catch(()=>null);if(!u||u.error)return;
 usage=u;usageAt=Date.now();const q=$("#quota");if(q){q.innerHTML=quotaCard();drawSparks()}
 const mb=$("#msgs"),cf=$("#cf"),lim=$("#limits");if(mb){mb.innerHTML=msgCard();drawMsgs()}if(cf)cf.innerHTML=cfCard();if(lim)lim.innerHTML=limitsCard();
}
addEventListener("hashchange",()=>{const t=pick(location.hash.slice(1));if(data&&t!==tab){tab=t;localStorage.setItem("hbTab",tab);render();scrollTo(0,0)}});
addEventListener("resize",()=>{if(data){drawMain();drawHeat();drawSparks();drawUptime();drawMsgs()}});
load();setInterval(tickClock,1000);
setInterval(()=>{if(!key||!auto||document.visibilityState!=="visible"||(document.activeElement&&document.activeElement.id==="mtxt")||memePrev)return;if(Date.now()-lastLoad>55000)load();else if(Date.now()-usageAt>14000)loadUsage()},5000);
</script></body></html>`;
