// HUNT's BOTS — health dashboard page. Futuristic "HUD" look (dark by default, light available), four tabs:
// Overview, AI core, Reliability, Activity. Holds no data itself: it asks /api/health and /api/usage with the
// dashboard key the visitor enters (kept in their browser).
export const DASHBOARD_HTML = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>HUNT's BOTS · Health</title>
<meta name="robots" content="noindex">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Orbitron:wght@500;600;700&family=Rajdhani:wght@500;600;700&family=Inter:wght@400;500;600&family=JetBrains+Mono:wght@400;500;600&family=Material+Symbols+Rounded:opsz,wght,FILL,GRAD@24,400,1,0&display=swap" rel="stylesheet">
<style>
:root{
 --bg:#060304;--panel:rgba(26,10,9,.74);--panel2:rgba(52,22,16,.4);--line:rgba(240,181,74,.15);--line2:rgba(240,181,74,.42);
 --acc:#f0b54a;--acc-soft:rgba(240,181,74,.08);--red:#e3263b;--red-soft:rgba(227,38,59,.14);--txt:#f6ecdc;--mut:#b59d87;--dim:#6f5b4d;
 --s1:#f0b54a;--grid:rgba(240,181,74,.06);--axis:rgba(240,181,74,.3);
 --good:#35e08a;--warning:#ff9f1a;--serious:#ff6236;--critical:#ff2a44;
 --h0:rgba(240,181,74,.05);--h1:#3a1a12;--h2:#5e2716;--h3:#8a3c17;--h4:#b9601c;--h5:#e09530;--h6:#ffd27a;
 --glow:rgba(227,38,59,.16);--amb:rgba(240,181,74,.06);color-scheme:dark}
:root[data-theme=light]{
 --bg:#f2ede4;--panel:rgba(255,252,246,.9);--panel2:rgba(244,234,218,.85);--line:rgba(150,98,20,.18);--line2:rgba(150,98,20,.45);
 --acc:#a8711a;--acc-soft:rgba(168,113,26,.08);--red:#c0172b;--red-soft:rgba(192,23,43,.08);--txt:#2a1610;--mut:#6f5546;--dim:#a8907d;
 --s1:#b07a1e;--grid:rgba(150,98,20,.08);--axis:rgba(150,98,20,.32);
 --good:#0a8f55;--warning:#c96a00;--serious:#d24a1c;--critical:#c4142e;
 --h0:#eee3d2;--h1:#f4dcb6;--h2:#eac38a;--h3:#dba35a;--h4:#c47f2e;--h5:#9e5a17;--h6:#6c3a0c;
 --glow:rgba(192,23,43,.07);--amb:rgba(168,113,26,.05);color-scheme:light}
*{box-sizing:border-box}
html{background:var(--bg)}
body{margin:0;min-height:100vh;color:var(--txt);font:14px/1.5 Inter,system-ui,-apple-system,"Segoe UI",sans-serif;-webkit-font-smoothing:antialiased;
 background:radial-gradient(900px 520px at 50% -14%,var(--glow),transparent 65%),radial-gradient(700px 420px at 100% 110%,var(--amb),transparent 60%),var(--bg);background-attachment:fixed}
body::before{content:"";position:fixed;inset:0;pointer-events:none;z-index:0;background-image:repeating-radial-gradient(circle at 50% 6%,transparent 0 139px,var(--grid) 139px 140px),linear-gradient(var(--grid) 1px,transparent 1px),linear-gradient(90deg,var(--grid) 1px,transparent 1px);background-size:auto,48px 48px,48px 48px;-webkit-mask:radial-gradient(ellipse at 50% 30%,#000 30%,transparent 78%);mask:radial-gradient(ellipse at 50% 30%,#000 30%,transparent 78%)}
body::after{content:"";position:fixed;left:0;right:0;top:-20vh;height:20vh;pointer-events:none;z-index:0;background:linear-gradient(transparent,var(--glow),transparent);opacity:.35;animation:scan 9s linear infinite}
@keyframes scan{to{transform:translateY(140vh)}}@keyframes spin{to{transform:rotate(360deg)}}@keyframes blink{50%{opacity:.35}}
@keyframes rise{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}
#root{position:relative;z-index:1}
.ms{font-family:"Material Symbols Rounded";font-weight:normal;font-style:normal;font-size:20px;line-height:1;display:inline-block;font-feature-settings:"liga";user-select:none;vertical-align:middle}
.mono{font-family:"JetBrains Mono",ui-monospace,monospace}
.muted{color:var(--mut)}.small{font-size:12px}
/* header */
.bar::after{content:"";position:absolute;left:0;right:0;bottom:-1px;height:1px;background:linear-gradient(90deg,transparent,var(--red) 25%,var(--acc) 50%,var(--red) 75%,transparent)}
.bar{position:sticky;top:0;z-index:5;box-shadow:0 2px 26px var(--glow);background:color-mix(in srgb,var(--bg) 80%,transparent);backdrop-filter:blur(12px);border-bottom:1px solid var(--line)}
.bar .in{max-width:1240px;margin:0 auto;padding:10px 20px;display:flex;align-items:center;gap:12px;flex-wrap:wrap}
.brand{display:flex;align-items:center;gap:10px}.brand b{display:block;font:700 15px Orbitron,sans-serif;letter-spacing:.22em}.brand span{display:block;font:500 9px "JetBrains Mono",monospace;letter-spacing:.32em;color:var(--acc)}
.logo{width:34px;height:34px;flex:none}.logo circle{fill:none;stroke:var(--red)}.logo .o{stroke-dasharray:4 5;transform-origin:20px 20px;animation:spin 12s linear infinite}.logo .c{fill:var(--acc);stroke:none;filter:drop-shadow(0 0 4px var(--acc))}
.tabs{display:flex;gap:4px;order:9;width:100%;padding-top:8px;border-top:1px solid var(--line)}
.tabs button{position:relative;display:flex;gap:7px;align-items:center;border:1px solid transparent;background:transparent;color:var(--mut);padding:7px 20px;border-radius:0;clip-path:polygon(10px 0,100% 0,calc(100% - 10px) 100%,0 100%);font:700 13px Rajdhani,sans-serif;letter-spacing:.16em;text-transform:uppercase;cursor:pointer}
.tabs button:hover{color:var(--txt);background:var(--acc-soft)}
.tabs button.on{color:#fff;background:linear-gradient(90deg,var(--red),color-mix(in srgb,var(--red) 50%,var(--acc)))}.tabs button.on .bdg{box-shadow:0 0 0 1.5px #fff}
.tabs .ms{font-size:18px}
.bdg{display:inline-grid;place-items:center;min-width:16px;height:16px;padding:0 4px;border-radius:8px;background:var(--critical);color:#fff;font:600 10px "JetBrains Mono",monospace;font-style:normal;letter-spacing:0}.bdg:empty{min-width:8px;width:8px;height:8px;padding:0}
.sp{flex:1}
.pill{display:inline-flex;align-items:center;gap:7px;font:700 12px Rajdhani,sans-serif;letter-spacing:.14em;text-transform:uppercase;padding:5px 11px;border:1px solid var(--line);border-radius:20px;white-space:nowrap}
.pill i{width:8px;height:8px;border-radius:50%;background:var(--c);box-shadow:0 0 8px var(--c);animation:blink 2.2s infinite}
.clk{font-size:12px;color:var(--mut);min-width:94px;text-align:right}
.ib{width:36px;height:36px;border-radius:4px;border:1px solid transparent;background:transparent;color:var(--mut);cursor:pointer;display:grid;place-items:center}
.ib:hover{color:var(--acc);border-color:var(--line);background:var(--acc-soft)}
.switch{display:flex;align-items:center;gap:7px;font:700 12px Rajdhani,sans-serif;letter-spacing:.14em;text-transform:uppercase;color:var(--mut);cursor:pointer}
.switch input{appearance:none;width:34px;height:18px;border-radius:9px;background:transparent;border:1px solid var(--line2);position:relative;cursor:pointer;margin:0}
.switch input::after{content:"";position:absolute;top:3px;left:3px;width:10px;height:10px;border-radius:50%;background:var(--dim);transition:.2s}
.switch input:checked{border-color:var(--acc)}.switch input:checked::after{left:19px;background:var(--acc);box-shadow:0 0 8px var(--acc)}
@media (max-width:700px){.tabs button{flex:1;justify-content:center;padding:7px 4px}}
@media (max-width:600px){.tabs .lb,.clk,.switch span,.pill{display:none}.bar .in{padding:8px 10px;gap:4px}.brand span{display:none}.brand b{font-size:12px;letter-spacing:.14em}.ib{width:30px;height:30px}.logo{width:28px;height:28px}}
/* panels */
main{max-width:1240px;margin:0 auto;padding:18px 20px 44px}
main.anim .panel{animation:rise .45s both}main.anim .panel:nth-child(2),main.anim .g2 .panel:nth-child(1){animation-delay:.06s}main.anim .panel:nth-child(3),main.anim .g2 .panel:nth-child(2){animation-delay:.12s}
.panel{position:relative;background:var(--panel);border:1px solid var(--line);border-radius:2px;padding:18px;margin-bottom:14px;min-width:0;backdrop-filter:blur(6px)}
.panel::before{content:"";position:absolute;inset:-1px;pointer-events:none;border-radius:2px;opacity:.9;background:
 linear-gradient(var(--acc),var(--acc)) left top/18px 2px no-repeat,linear-gradient(var(--acc),var(--acc)) left top/2px 18px no-repeat,
 linear-gradient(var(--red),var(--red)) right bottom/28px 2px no-repeat,linear-gradient(var(--red),var(--red)) right bottom/2px 28px no-repeat}
.panel::after{content:"";position:absolute;top:7px;right:12px;width:38px;height:3px;background:repeating-linear-gradient(90deg,var(--acc) 0 6px,transparent 6px 10px);opacity:.45;pointer-events:none}
.ph{display:flex;align-items:flex-start;gap:10px;margin-bottom:14px;flex-wrap:wrap}.ph>.ms{color:var(--acc);font-size:20px;margin-top:1px}
.pt{flex:1;min-width:200px}.pt h2{margin:0;font:600 12px Orbitron,sans-serif;letter-spacing:.16em;text-transform:uppercase;color:var(--txt)}.pt h2 .n{color:var(--red);margin-right:10px;font-family:"JetBrains Mono",monospace;font-weight:500}
.pt p{margin:3px 0 0;font-size:12px;color:var(--mut)}
.tools{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.g2{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(380px,100%),1fr));gap:14px;margin-bottom:14px}.g2>.panel{margin-bottom:0}
/* core status */
.core{display:grid;grid-template-columns:1.3fr 1fr;gap:24px;align-items:center;padding:22px}
.core-l{display:flex;gap:22px;align-items:center;min-width:0}
.reactor{width:176px;height:176px;flex:none;overflow:visible}
.r-out{fill:none;stroke:var(--line2);stroke-width:1;stroke-dasharray:2 7;transform-origin:100px 100px;animation:spin 50s linear infinite}
.r-trk{fill:none;stroke:var(--line);stroke-width:2}.r-on{stroke:var(--acc);stroke-width:3.4;filter:drop-shadow(0 0 3px var(--acc))}.r-off{stroke:var(--line2);stroke-width:3.4;opacity:.4}.r-in{fill:none;stroke:var(--red);stroke-width:1.5;stroke-dasharray:22 6 4 6;opacity:.75;transform-origin:100px 100px;animation:spin 26s linear infinite}
.r-arc{fill:none;stroke:var(--c);stroke-width:3;stroke-linecap:round;filter:drop-shadow(0 0 6px var(--c))}
.r-tick{transform-origin:100px 100px;animation:spin 120s linear infinite reverse}.r-tick line{stroke:var(--line2);stroke-width:1}
.r-big{font:600 28px "JetBrains Mono",monospace;fill:var(--txt);text-anchor:middle}.r-sm{font:600 7.5px Orbitron,sans-serif;letter-spacing:.2em;fill:var(--mut);text-anchor:middle}
.greet{font:500 12px "JetBrains Mono",monospace;color:var(--acc)}.greet::after{content:"_";animation:blink 1s steps(1) infinite}
.core h1{margin:6px 0 10px;font:700 21px Orbitron,sans-serif;letter-spacing:.1em;text-transform:uppercase;text-shadow:0 0 18px color-mix(in srgb,currentColor 45%,transparent)}
.probs{margin:0 0 8px;padding:0;list-style:none}.probs li{display:flex;gap:8px;align-items:center;margin:4px 0;font-size:13px}
.dot{width:8px;height:8px;border-radius:50%;flex:none;display:inline-block}
.ros{display:grid;grid-template-columns:repeat(3,1fr);gap:16px 12px}
.ro{border-left:2px solid var(--red);padding:3px 0 3px 12px}.ro span{display:block;font:700 12px Rajdhani,sans-serif;letter-spacing:.15em;text-transform:uppercase;color:var(--mut)}
.ro b{display:block;font:600 21px "JetBrains Mono",monospace;margin-top:5px;font-variant-numeric:tabular-nums}
@media (max-width:920px){.core{grid-template-columns:1fr}}
@media (max-width:540px){.core-l{flex-direction:column;align-items:flex-start}.ros{grid-template-columns:repeat(2,1fr)}.reactor{width:150px;height:150px}.core{padding:16px}}
/* controls */
.seg{display:inline-flex;border:1px solid var(--line2);border-radius:4px;overflow:hidden}
.seg button{border:0;background:transparent;color:var(--mut);padding:5px 11px;font:700 12px Rajdhani,sans-serif;letter-spacing:.12em;text-transform:uppercase;cursor:pointer}
.seg button+button{border-left:1px solid var(--line2)}.seg button.on{background:var(--acc-soft);color:var(--acc)}
.btn{border:1px solid var(--line2);background:var(--acc-soft);color:var(--acc);border-radius:0;clip-path:polygon(8px 0,100% 0,100% calc(100% - 8px),calc(100% - 8px) 100%,0 100%,0 8px);padding:8px 14px;font:700 12px Rajdhani,sans-serif;letter-spacing:.13em;text-transform:uppercase;cursor:pointer;display:inline-flex;gap:7px;align-items:center}
.btn .ms{font-size:17px}.btn:not(:disabled):hover{box-shadow:0 0 16px var(--glow);border-color:var(--acc)}.btn:disabled{opacity:.5;cursor:default}
.chip{display:inline-flex;align-items:center;gap:5px;padding:3px 9px 3px 6px;border-radius:4px;font:500 11px "JetBrains Mono",monospace;border:1px solid var(--line);background:var(--panel2);color:var(--txt);white-space:nowrap}
.chip .ms{font-size:15px}.chip.good .ms{color:var(--good)}.chip.warning .ms{color:var(--warning)}.chip.serious .ms{color:var(--serious)}.chip.critical .ms{color:var(--critical)}
.fchip{border:1px solid var(--line);background:transparent;color:var(--mut);border-radius:4px;padding:4px 11px;font:500 12px Inter,sans-serif;cursor:pointer}.fchip.on{border-color:var(--line2);background:var(--acc-soft);color:var(--acc)}
/* lists, stats */
.list{display:flex;flex-direction:column;gap:8px}
.item{display:flex;gap:12px;align-items:center;padding:10px 12px;border:1px solid var(--line);border-radius:4px;background:var(--panel2)}
.av{width:34px;height:34px;border-radius:50%;display:grid;place-items:center;flex:none;border:1px solid var(--line2);color:var(--acc);background:var(--acc-soft);font:600 13px "JetBrains Mono",monospace}.av .ms{font-size:18px}
.item .t{flex:1;min-width:0}.item .t b{display:block;font-weight:600}.item .t span{font-size:12px;color:var(--mut);display:block;overflow:hidden;text-overflow:ellipsis}
.chain{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-bottom:12px}
.meter{height:7px;border:1px solid var(--line);border-radius:2px;background:var(--panel2);overflow:hidden;margin-top:5px}
.meter i{display:block;height:100%;background:var(--s1);box-shadow:0 0 10px var(--s1);-webkit-mask:repeating-linear-gradient(90deg,#000 0 5px,transparent 5px 7px);mask:repeating-linear-gradient(90deg,#000 0 5px,transparent 5px 7px)}
.meter i.warning{background:var(--warning);box-shadow:0 0 10px var(--warning)}.meter i.serious{background:var(--serious);box-shadow:0 0 10px var(--serious)}.meter i.critical{background:var(--critical);box-shadow:0 0 10px var(--critical)}
.row{display:flex;justify-content:space-between;gap:8px;align-items:baseline;margin:10px 0 0}.row small{color:var(--mut);font-family:"JetBrains Mono",monospace}
.stats{display:grid;grid-template-columns:1fr 1fr;gap:10px}.stats div{border-left:2px solid var(--line2);padding:6px 12px;background:var(--panel2);border-radius:0 4px 4px 0}
.stats b{display:block;font:600 21px "JetBrains Mono",monospace}.stats span{font-size:11px;color:var(--mut)}
.empty{display:flex;gap:10px;align-items:center;color:var(--mut);padding:13px;border:1px dashed var(--line);border-radius:4px}
/* charts */
.chart{position:relative}.chart svg{display:block;width:100%}.chart svg path,.spark svg path{filter:drop-shadow(0 0 3px color-mix(in srgb,var(--s1) 70%,transparent))}
.legend{display:flex;gap:14px;flex-wrap:wrap;font-size:11px;color:var(--mut);margin-top:8px}.legend i{display:inline-block;width:9px;height:9px;border-radius:2px;margin-right:6px;vertical-align:-1px}
#tip{position:fixed;pointer-events:none;background:var(--bg);border:1px solid var(--line2);color:var(--txt);border-radius:4px;padding:8px 10px;font:12px/1.5 "JetBrains Mono",monospace;box-shadow:0 0 18px var(--glow);display:none;z-index:20;white-space:nowrap}
.big{font:600 38px/1.1 "JetBrains Mono",monospace;color:var(--acc);margin:0 0 14px}.big small{font:700 12px Rajdhani,sans-serif;letter-spacing:.14em;text-transform:uppercase;color:var(--mut);margin-left:10px}
/* quota */
.quota{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(360px,100%),1fr));gap:14px}
.qm{border:1px solid var(--line);border-radius:4px;background:var(--panel2);padding:16px}
.qm .hd{display:flex;align-items:center;gap:10px;margin-bottom:14px}.qm .hd .t{flex:1;min-width:0}.qm .hd b{display:block;font:600 14px "JetBrains Mono",monospace}.qm .hd span{font-size:12px;color:var(--mut)}
.qg{display:grid;grid-template-columns:1fr 1fr;gap:14px 18px}
.qg .l{display:flex;justify-content:space-between;gap:6px;font:700 12px Rajdhani,sans-serif;letter-spacing:.14em;text-transform:uppercase;color:var(--mut)}
.qg .v{font:600 19px "JetBrains Mono",monospace;margin-top:4px}.qg .v small{font-size:12px;font-weight:400;color:var(--mut)}
.qg .src{font-size:11px;color:var(--dim);margin-top:4px}
.qfoot{display:flex;flex-direction:column;gap:4px;font-size:12px;color:var(--mut);margin-top:12px}.qfoot>div{display:flex;gap:6px;align-items:flex-start}.qfoot .ms{font-size:16px}
.spark{margin-top:14px}.spark svg{display:block;width:100%}
.live{display:inline-flex;align-items:center;gap:7px;font:500 11px "JetBrains Mono",monospace;color:var(--mut)}.live i{width:7px;height:7px;border-radius:50%;background:var(--good);box-shadow:0 0 8px var(--good);animation:blink 1.6s infinite}
@media (max-width:480px){.qg{grid-template-columns:1fr}.qm{padding:12px}.qm .hd{flex-wrap:wrap}.qm .hd .t{flex-basis:calc(100% - 46px)}.qm .hd .chip{margin-left:44px}}
.bdays{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(150px,100%),1fr));gap:10px;margin-bottom:16px}
.bd{position:relative;border:1px solid var(--line);background:var(--panel2);padding:12px 14px;clip-path:polygon(0 0,calc(100% - 10px) 0,100% 10px,100% 100%,0 100%)}
.bd .cd{font:600 26px "JetBrains Mono",monospace;color:var(--acc);line-height:1}.bd .cd small{font:700 12px Rajdhani,sans-serif;letter-spacing:.14em;margin-left:6px;color:var(--mut)}
.bd b{display:block;margin-top:8px}.bd span{font-size:12px;color:var(--mut)}
@media (max-width:480px){.bd{padding:10px}.bd .cd{font-size:20px}#crew td,#crew th{padding:8px 6px}}
.bd.today{border-color:var(--red);box-shadow:0 0 18px var(--glow)}.bd.today .cd{color:var(--red)}
.nick{display:inline-block;padding:1px 8px;border:1px solid var(--line2);color:var(--acc);font:500 12px "JetBrains Mono",monospace}
.mtxt{width:100%;resize:vertical;min-height:110px;padding:11px 12px;border:1px solid var(--line2);background:var(--panel2);color:var(--txt);font:13px/1.6 "JetBrains Mono",monospace;outline:none}.mtxt:focus{border-color:var(--acc);box-shadow:0 0 14px var(--glow)}
.mood{display:inline-block;padding:0 7px;margin:1px 0;border:1px solid var(--line);color:var(--acc);font:700 11px Rajdhani,sans-serif;letter-spacing:.1em;text-transform:uppercase}
.mh{margin:20px 0 10px;font:700 12px Rajdhani,sans-serif;letter-spacing:.16em;text-transform:uppercase;color:var(--mut)}
.upstats{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-top:14px}
/* table */
table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}
th,td{text-align:left;padding:8px 10px;border-bottom:1px solid var(--line);vertical-align:top}
th{font:700 12px Rajdhani,sans-serif;letter-spacing:.14em;text-transform:uppercase;color:var(--mut);position:sticky;top:0;background:var(--bg)}
td{font-size:13px}td.n,th.n{text-align:right}td.n,td.tm{font-family:"JetBrains Mono",monospace;font-size:12px}tr:hover td{background:var(--acc-soft)}
.scroll{max-height:460px;overflow:auto}
/* login, snack, footer */
.login{max-width:400px;margin:12vh auto;text-align:center;padding:30px 28px}.login .reactor{margin:0 auto 6px;width:150px;height:150px}
.login h2{margin:0;font:700 20px Orbitron,sans-serif;letter-spacing:.24em}.login p{margin:4px 0 0;font:500 11px "JetBrains Mono",monospace;color:var(--acc);letter-spacing:.2em}
.field{margin:22px 0 12px;text-align:left}.field label{display:block;font:700 12px Rajdhani,sans-serif;letter-spacing:.16em;text-transform:uppercase;color:var(--mut);margin-bottom:6px}
.field input{width:100%;padding:11px 12px;border-radius:4px;border:1px solid var(--line2);background:var(--panel2);color:var(--txt);font:14px "JetBrains Mono",monospace;outline:none}.field input:focus{border-color:var(--acc);box-shadow:0 0 14px var(--glow)}
.snack{position:fixed;left:50%;bottom:24px;transform:translateX(-50%) translateY(140px);background:var(--bg);border:1px solid var(--line2);color:var(--txt);padding:11px 16px;border-radius:4px;box-shadow:0 0 20px var(--glow);transition:.25s;z-index:30;font:12px "JetBrains Mono",monospace}
.snack{visibility:hidden}.snack.on{visibility:visible;transform:translateX(-50%) translateY(0)}
footer{text-align:center;color:var(--dim);font:500 10px "JetBrains Mono",monospace;letter-spacing:.16em;margin-top:22px}
@media (prefers-reduced-motion:reduce){*,*::before,*::after{animation:none!important;transition:none!important}}
</style></head><body><div id="root"></div><div id="tip"></div><div class="snack" id="snack" role="status"></div>
<script>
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
const MN={rpm:"Requests / min",rpd:"Requests today",tpm:"Tokens / min",tpd:"Tokens today"};
const SRC={live:"Live from provider headers",published:"Published free-tier limit",estimate:"Estimated limit (Google sets it per project)",configured:"Limit you configured","from 429":"Learned from a rate-limit error"};
const CFN={requests:"Runs today",rowsRead:"Database reads today",rowsWritten:"Database writes today",storage:"Database size"};
const full=(n)=>Number(n||0).toLocaleString("en-US");
const mb=(n)=>(n/1e6).toFixed(n<1e7?2:0)+" MB";
const TABS=[["overview","Overview","radar"],["ai","AI core","memory"],["rel","Reliability","shield"],["act","Activity","insights"]];
const chip=(lvl,text)=>'<span class="chip '+lvl+'"><span class="ms">'+LV[lvl][0]+'</span>'+esc(text||LV[lvl][1])+'</span>';
const icon=(n)=>'<span class="ms" aria-hidden="true">'+n+'</span>';
const ibtn=(id,ic,t)=>'<button class="ib" id="'+id+'" title="'+t+'" aria-label="'+t+'">'+icon(ic)+'</button>';
const panel=(n,ic,title,sub,body,tools,id)=>'<section class="panel"'+(id?' id="'+id+'"':'')+'><div class="ph">'+icon(ic)+'<div class="pt"><h2><span class="n">'+n+'</span>'+title+'</h2>'+(sub?'<p>'+sub+'</p>':'')+'</div>'+(tools?'<div class="tools">'+tools+'</div>':'')+'</div>'+body+'</section>';
let usage=null,usageAt=0,upRange=24,crewF="all",memeList=null,memePrev=null,memeDraft="",memeBusy=null,tab=localStorage.getItem("hbTab")||"overview";
let key=localStorage.getItem("botHealthKey")||"",data=null,auto=localStorage.getItem("hbAuto")!=="0",view="time",range=24,filter="all",lastLoad=0;
const theme=()=>localStorage.getItem("hbTheme")||"dark";
document.documentElement.dataset.theme=theme();
function snack(t){const s=$("#snack");s.textContent=t;s.classList.add("on");clearTimeout(s._t);s._t=setTimeout(()=>s.classList.remove("on"),3200)}
function logo(){return '<svg class="logo" viewBox="0 0 40 40" aria-hidden="true"><circle class="o" cx="20" cy="20" r="17" stroke-width="1.5"/><circle cx="20" cy="20" r="11" stroke-width="1"/><circle class="c" cx="20" cy="20" r="5"/></svg>'}
function reactor(pct,lvl,big,small){
 const p=pct==null?0:Math.max(0,Math.min(1,pct)),N=60,r=74,c=2*Math.PI*r;let seg="",ticks="";
 const ln=(a,r1,r2,cls)=>'<line x1="'+(100+r1*Math.cos(a)).toFixed(1)+'" y1="'+(100+r1*Math.sin(a)).toFixed(1)+'" x2="'+(100+r2*Math.cos(a)).toFixed(1)+'" y2="'+(100+r2*Math.sin(a)).toFixed(1)+'"'+(cls?' class="'+cls+'"':'')+'/>';
 for(let i=0;i<N;i++)seg+=ln(i/N*2*Math.PI-Math.PI/2+0.03,83,93,i<Math.round(p*N)?"r-on":"r-off");
 for(let i=0;i<72;i++)ticks+=ln(i*5*Math.PI/180,i%6?64:59,68);
 return '<svg class="reactor" viewBox="0 0 200 200" role="img" aria-label="'+esc(small+": "+big)+'" style="--c:'+DOT[lvl]+'"><defs><radialGradient id="rg"><stop offset="0" style="stop-color:'+DOT[lvl]+';stop-opacity:.3"/><stop offset="1" style="stop-color:'+DOT[lvl]+';stop-opacity:0"/></radialGradient></defs>'+
  '<circle class="r-out" cx="100" cy="100" r="98"/><g>'+seg+'</g><circle class="r-trk" cx="100" cy="100" r="'+r+'"/>'+(p?'<circle class="r-arc" cx="100" cy="100" r="'+r+'" stroke-dasharray="'+(p*c).toFixed(1)+' '+c.toFixed(1)+'" transform="rotate(-90 100 100)"/>':'')+
  '<g class="r-tick">'+ticks+'</g><circle class="r-in" cx="100" cy="100" r="54"/><circle cx="100" cy="100" r="50" fill="url(#rg)"/><text x="100" y="106" class="r-big">'+esc(big)+'</text><text x="100" y="124" class="r-sm">'+esc(small)+'</text></svg>';
}

function login(msg){
 $("#root").innerHTML='<div class="panel login">'+reactor(null,"good","– –","STANDBY")+'<h2>HUNT&#39;S BOTS</h2><p>AUTHORIZATION REQUIRED</p>'+
 '<div class="field"><label for="k">Dashboard key</label><input id="k" type="password" autocomplete="current-password"></div>'+
 '<button class="btn" id="go" style="width:100%;justify-content:center">'+icon("power_settings_new")+'Engage</button><p class="small" style="color:var(--critical);min-height:1em;letter-spacing:0">'+esc(msg||"")+'</p></div>';
 $("#go").onclick=()=>{key=$("#k").value.trim();localStorage.setItem("botHealthKey",key);load(false,true)};
 $("#k").onkeydown=(e)=>{if(e.key==="Enter")$("#go").click()};$("#k").focus();
}
async function api(path,opts){return fetch(path,Object.assign({headers:{authorization:"Bearer "+key}},opts||{})).catch(()=>null)}
async function load(probe,anim){
 if(!key)return login();
 const r=await api("/api/health"+(probe?"?probe=1":""));
 if(!r){snack("Uplink lost. Retrying in a minute.");return}
 if(r.status===403){localStorage.removeItem("botHealthKey");key="";return login("That key didn’t work.")}
 const first=!data,prevAi=data&&data.ai;data=await r.json();if(!probe&&prevAi)data.ai=prevAi;if(data.usage&&!data.usage.error){usage=data.usage;usageAt=Date.now()}lastLoad=Date.now();render(first||anim);
}

function badge(t){
 const d=data;
 if(t==="rel"){const n=((d.uptime&&d.uptime.outages)||[]).filter(o=>(o.end||Date.now())>=Date.now()-864e5).length+d.summary.failed+d.summary.cutOff;return n?'<i class="bdg" title="'+n+' in the last 24 h">'+n+'</i>':''}
 if(t==="ai"){const w=((usage&&usage.models)||[]).find(m=>m.status!=="good");return w?'<i class="bdg" style="background:'+DOT[w.status]+'" title="'+QL[w.status]+'"></i>':''}
 return "";
}
function render(anim){
 const d=data;
 $("#root").innerHTML='<header class="bar"><div class="in"><div class="brand">'+logo()+'<div><b>HUNT&#39;S BOTS</b><span>OPS CENTER</span></div></div>'+
 '<nav class="tabs" role="tablist" aria-label="Sections">'+TABS.map(([id,l,ic])=>'<button role="tab" aria-selected="'+(tab===id)+'" data-t="'+id+'" class="'+(tab===id?"on":"")+'">'+icon(ic)+'<span class="lb">'+l+'</span>'+badge(id)+'</button>').join("")+'</nav>'+
 '<div class="sp"></div><span class="pill" style="--c:'+DOT[d.status]+'"><i></i>'+LV[d.status][1]+'</span><span class="clk mono" id="clk"></span>'+
 '<label class="switch" title="Live updates"><input type="checkbox" id="auto"'+(auto?" checked":"")+'><span>Live</span></label>'+
 ibtn("exp","download","Export activity (CSV)")+ibtn("thm",theme()==="dark"?"light_mode":"dark_mode","Toggle theme")+ibtn("ref","refresh","Refresh now")+ibtn("out","logout","Sign out")+
 '</div></header><main'+(anim?' class="anim"':'')+'>'+body(d)+
 '<footer>HUNT&#39;S BOTS · SYNC '+new Date(d.generatedAt).toLocaleTimeString()+(auto?' · HEALTH 60 S · QUOTA 15 S':' · LIVE PAUSED')+'</footer></main>';
 wire();wireMemes();if(tab==="ai"&&!memeList)loadMemes();tickClock();drawMain();drawHeat();drawSparks();drawUptime();drawMsgs();
}
function body(d){
 if(tab==="ai")return '<div id="quota">'+quotaCard()+'</div>'+aiCard(d)+'<div id="memes">'+memeCard()+'</div>';
 if(tab==="rel")return uptimeCard(d)+incidentsCard(d);
 if(tab==="act")return '<div class="g2">'+heatCard()+commCard(d)+'</div>'+crewCard(d)+activityCard(d);
 return core(d)+perfCard()+'<div class="g2"><div id="msgs">'+msgCard()+'</div><div id="cf">'+cfCard()+'</div></div><div class="g2">'+botsCard(d)+platformCard(d)+'</div>';
}
function msgCard(){
 const m=usage&&usage.cloudflare&&usage.cloudflare.messages,sub="Text messages the bot has read from the Telegram group.";
 if(!m)return panel("02","forum","Messages processed",sub,'<div class="empty">'+icon("hourglass_empty")+'Waiting for the first count.</div>');
 return panel("02","forum","Messages processed",sub,'<div class="big">'+full(m.total)+'<small>all time</small></div>'+
  '<div class="stats"><div><b>'+full(m.today)+'</b><span>Today (UTC day)</span></div><div><b>'+full(m.live)+'</b><span>Live from the chat</span></div><div><b>'+full(m.imported)+'</b><span>Old chat import</span></div><div><b>'+full(m.replies)+'</b><span>AI replies sent</span></div></div>'+
  (m.searchable?'<p class="small muted" style="margin:12px 0 0">'+full(m.searchable)+' old messages are stored as searchable memory.</p>':'')+
  '<div class="chart" id="msgd" style="margin-top:14px"></div>'+
  (m.before?'<p class="small muted" style="margin:10px 0 0">Counted live since '+esc(usage.cloudflare.since||"today")+'. The '+full(m.before)+' live messages before that are an estimate.</p>':''));
}
function cfCard(){
 const c=usage&&usage.cloudflare,sub="This bot’s share of the Workers Free plan limits.";
 if(!c)return panel("03","cloud","Cloudflare usage",sub,'<div class="empty">'+icon("hourglass_empty")+'Waiting for the first count.</div>');
 return panel("03","cloud","Cloudflare usage",sub,'<div class="qg">'+c.meters.map(x=>{const f=x.key==="storage"?mb:fmtN,lv=x.pct>=1?"critical":x.pct>=.9?"serious":x.pct>=.7?"warning":"";
   return '<div><div class="l"><span>'+CFN[x.key]+'</span><span>'+(x.pct>0&&x.pct<.01?"&lt;1":Math.round(x.pct*100))+'%</span></div><div class="v">'+f(x.used)+' <small>/ '+f(x.limit)+'</small></div><div class="meter" role="meter" aria-valuenow="'+x.used+'" aria-valuemax="'+x.limit+'" aria-label="'+CFN[x.key]+'"><i class="'+lv+'" style="width:'+(Math.min(1,x.pct)*100)+'%"></i></div></div>'}).join("")+'</div>'+
  '<div class="qfoot"><div>'+icon("schedule")+full(c.crons)+' scheduled runs + '+full(c.web)+' web requests today</div><div>'+icon("restart_alt")+'Daily limits reset in '+dur(c.resetAt-Date.now())+' (00:00 UTC)</div><div>'+icon("info")+'Counted by the bot itself since '+esc(c.since||"today")+'. Other apps in your Cloudflare account are not included.</div></div>',
  chip(c.status,c.status==="critical"?"Limit reached":QL[c.status]));
}
function drawMsgs(){
 const box=$("#msgd"),m=usage&&usage.cloudflare&&usage.cloudflare.messages;if(!box||!m)return;const W=box.clientWidth||340,H=86,B=16,ph=H-B-4,n=m.daily.length,slot=W/n,bw=Math.min(24,Math.max(3,slot-4)),max=Math.max(1,...m.daily.map(x=>x.n||0));let g="";
 const name=(s)=>new Date(s+"T12:00:00Z").toLocaleDateString([], {month:"short",day:"numeric",timeZone:"UTC"});
 m.daily.forEach((x,i)=>{const X=i*slot+(slot-bw)/2;g+=x.n?bar(X,H-B,bw,Math.max(2,x.n/max*ph),"var(--s1)"):'<rect x="'+X+'" y="'+(H-B-2)+'" width="'+bw+'" height="2" rx="1" fill="var(--grid)"/>';g+='<rect data-i="'+i+'" x="'+(i*slot)+'" y="0" width="'+slot+'" height="'+H+'" fill="transparent"/>'});
 g+='<text x="0" y="'+(H-2)+'" '+TX+'>'+name(m.daily[0].day)+'</text><text x="'+W+'" y="'+(H-2)+'" text-anchor="end" '+TX+'>today'+(m.daily.some(x=>x.n)?' · peak '+full(max)+'/day':' · nothing counted yet')+'</text>';
 box.innerHTML='<svg viewBox="0 0 '+W+' '+H+'" height="'+H+'" role="img" aria-label="Messages read per day, last 14 days">'+g+'</svg>';
 const svg=box.querySelector("svg");svg.onmousemove=(ev)=>{const i=ev.target.dataset&&ev.target.dataset.i;if(i==null)return hideTip();const x=m.daily[i];showTip(ev,'<b>'+name(x.day)+'</b><br>'+(x.n==null?"Not counted yet":full(x.n)+" message"+(x.n===1?"":"s")))};svg.onmouseleave=hideTip;
}
function greet(){const h=new Date().getHours();return (h<5?"Working late":h<12?"Good morning":h<17?"Good afternoon":"Good evening")+". Fleet status follows"}
function core(d){
 const s=d.summary,inc=s.failed+s.cutOff;
 const k=(l,v,lv)=>'<div class="ro"><span>'+l+'</span><b'+(lv?' style="color:'+DOT[lv]+'"':'')+'>'+esc(v)+'</b></div>';
 return '<section class="panel core"><div class="core-l">'+reactor(s.availability7d,d.status,pctf(s.availability7d),"AVAILABILITY · 7D")+'<div><div class="greet">'+greet()+'</div><h1 style="color:'+DOT[d.status]+'">'+HERO[d.status]+'</h1>'+
  (d.problems.length?'<ul class="probs">'+d.problems.slice(0,4).map(p=>'<li><span class="dot" style="background:'+DOT[p.level]+'"></span>'+esc(p.text)+'</li>').join("")+'</ul>':'<p class="muted" style="margin:0 0 8px">Every health check is passing. No incidents in the last 24 hours.</p>')+
  '<div class="small muted mono">'+s.replies7d+' interactions · last 7 days</div></div></div>'+
  '<div class="ros">'+k("Delivered · 24h",s.sent+" / "+s.total)+k("Success rate",pctf(s.successRate))+k("Median response",secs(s.p50))+k("p95 response",secs(s.p95))+k("Incidents · 24h",inc,inc?"serious":"")+k("Telegram p95",secs(s.deliveryP95))+'</div></section>';
}
function perfCard(){
 return panel("01","monitoring","Performance",view==="time"?"Response time per interaction, from Telegram receipt to reply delivered.":"Daily interaction volume and outcomes, last 7 days (IST).",'<div class="chart" id="chart"></div><div id="leg"></div>',
  (view==="time"?'<div class="seg" id="rng"><button data-r="24" class="'+(range===24?"on":"")+'">24 h</button><button data-r="168" class="'+(range===168?"on":"")+'">7 d</button></div>':'')+
  '<div class="seg" id="view"><button data-v="time" class="'+(view==="time"?"on":"")+'">Latency</button><button data-v="trend" class="'+(view==="trend"?"on":"")+'">Volume</button></div>');
}
function botsCard(d){
 return panel("04","smart_toy","Bot fleet","Telegram connectivity and message queues.",'<div class="list">'+d.bots.map(b=>{
  if(!b.ok)return '<div class="item"><div class="av" style="color:var(--critical);border-color:var(--critical)">!</div><div class="t"><b>Unreachable bot</b><span>'+esc(b.error)+'</span></div>'+chip("critical","Down")+'</div>';
  let lv="good",tx="Healthy";
  if(b.mode==="webhook"&&b.pending>5){lv="serious";tx=b.pending+" queued"}else if(b.mode==="webhook"&&b.lastError&&b.lastErrorAgoMin<60){lv="serious";tx="Delivery error"}else if(b.mode==="polling"&&b.pending>0){lv="warning";tx=b.pending+" unread"}
  return '<div class="item"><div class="av">'+esc((b.username||"?")[0].toUpperCase())+'</div><div class="t"><b>@'+esc(b.username)+'</b><span>'+(b.mode==="webhook"?"Webhook · Cloudflare":"Polling · local client")+' · '+b.pending+' queued'+(b.lastError?' · last error '+b.lastErrorAgoMin+' min ago':'')+'</span></div>'+chip(lv,tx)+'</div>';
 }).join("")+'</div>');
}
function platformCard(d){
 const b=d.birthday,a=d.alerts||{};
 const line=(ic,title,sub,c)=>'<div class="item"><div class="av">'+icon(ic)+'</div><div class="t"><b>'+title+'</b><span>'+sub+'</span></div>'+c+'</div>';
 return panel("05","dns","Platform services","Infrastructure, scheduled jobs and alerting.",'<div class="list">'+
  line("database","Cloudflare D1 database",d.db.ok?"Query latency "+secs(d.db.ms):esc(d.db.error),d.db.ok?chip("good","Online"):chip("critical","Offline"))+
  line("cake","Birthday scheduler","Daily at 00:00 IST · "+(b?"last run "+ago(b.ts)+(b.note?" · "+esc(b.note):""):"awaiting first run"),b?chip(ST[b.state][0],b.state==="sent"?"Completed":ST[b.state][1]):chip("good","Scheduled"))+
  line("notifications_active","Telegram alerts",a.enabled?"Checks every 10 min · DMs you on change"+(a.lastSentAt?" · last alert "+ago(a.lastSentAt):""):"Off · set the ALERT_CHAT_ID secret to enable",a.enabled?chip(a.level==="good"?"good":a.level,a.level==="good"?"Armed":"Alerting"):chip("warning","Disabled"))+
  '</div>'+(a.enabled?'<button class="btn" id="test" style="margin-top:12px">'+icon("send")+'Send test alert</button>':''));
}
function quotaCard(){
 const u=usage,live='<span class="live">'+(auto?'<i></i>LIVE':'PAUSED')+(usageAt?' · '+new Date(usageAt).toLocaleTimeString():'')+'</span>';
 const sub="Free-tier consumption per model against its rate limits. Updates every 15 s while Live is on.";
 if(!u||!u.models||!u.models.length)return panel("01","data_usage","AI quota &amp; usage",sub,'<div class="empty">'+icon("hourglass_empty")+(u&&u.error?esc(u.error):'No AI models configured.')+'</div>',live);
 return panel("01","data_usage","AI quota &amp; usage",sub,'<div class="quota">'+u.models.map((m,mi)=>{
  const foot=[];
  if(m.live&&m.live.at)foot.push(icon("sensors")+'Provider report '+ago(m.live.at)+(m.live.remainingRequests!=null?' · '+fmtN(m.live.remainingRequests)+' requests left':'')+(m.live.remainingTokens!=null?' · '+fmtN(m.live.remainingTokens)+' tokens/min left':''));
  foot.push(icon("restart_alt")+(m.resetAt?'Daily quota resets in '+dur(m.resetAt-Date.now())+' (midnight US Pacific)':esc(m.resetNote)));
  if(m.last429)foot.push('<span style="color:var(--critical);display:flex;gap:6px">'+icon("block")+'Last rate-limit error '+ago(m.last429)+'</span>');
  return '<div class="qm"><div class="hd"><div class="av">'+icon(mi?"swap_horiz":"bolt")+'</div><div class="t"><b>'+esc(m.model)+'</b><span>'+(m.provider==="gemini"?"Google Gemini":"Groq")+' · '+(mi?"backup #"+mi:"primary")+' · '+m.calls24h+' calls, '+fmtN(m.tokens24h)+' tokens (24 h)'+(m.failed24h?' · '+m.failed24h+' failed':'')+'</span></div>'+chip(m.status,QL[m.status])+'</div>'+
  '<div class="qg">'+m.meters.filter(x=>x.limit!=null||x.used).map(x=>{const p=x.pct==null?0:Math.min(1,x.pct);const lv=x.pct==null?"":x.pct>=1?"critical":x.pct>=.9?"serious":x.pct>=.7?"warning":"";
   return '<div><div class="l"><span>'+MN[x.key]+'</span><span>'+(x.pct==null?"no limit":Math.round(x.pct*100)+"%")+'</span></div><div class="v">'+fmtN(x.used)+(x.limit!=null?' <small>/ '+fmtN(x.limit)+'</small>':'')+'</div>'+
    (x.limit==null?'<div class="src">No daily token cap published</div>':'<div class="meter" role="meter" aria-valuenow="'+x.used+'" aria-valuemax="'+x.limit+'" aria-label="'+MN[x.key]+'"><i class="'+lv+'" style="width:'+(p*100)+'%"></i></div><div class="src">'+esc(SRC[x.source]||"")+'</div>')+'</div>'}).join("")+'</div>'+
  '<div class="spark" data-m="'+mi+'"></div><div class="qfoot">'+foot.map(f=>'<div>'+f+'</div>').join("")+'</div></div>'}).join("")+'</div>',live);
}
function aiCard(d){
 const s=d.summary,tot=Object.values(s.byModel).reduce((a,b)=>a+b,0);
 return panel("02","psychology","Failover chain","Model order, share of replies served, and live probes.",'<div class="chain">'+
  d.models.map((m,i)=>(i?'<span class="ms muted">arrow_forward</span>':'')+'<span class="chip">'+esc(m.split("/").slice(1).join("/"))+'</span>').join("")+'</div>'+
  (tot?Object.entries(s.byModel).sort((a,b)=>b[1]-a[1]).map(([m,n])=>'<div class="row"><span>'+esc(m.split("/").slice(1).join("/"))+'</span><small>'+n+' · '+Math.round(n/tot*100)+'%</small></div><div class="meter"><i style="width:'+(n/tot*100)+'%"></i></div>').join(""):'<div class="empty">'+icon("hourglass_empty")+'No replies in the last 24 hours.</div>')+
  '<p class="small muted" style="margin:12px 0">'+s.fallbacks+' failover'+(s.fallbacks===1?"":"s")+' to a backup model (24 h).</p>'+
  (d.ai?'<div class="list" style="gap:6px;margin-bottom:12px">'+d.ai.map(a=>'<div class="row" style="margin:0"><span class="mono small">'+esc(a.model)+'</span>'+(a.ok?chip("good",secs(a.ms)):chip("critical",a.status===429?"Rate limited":a.error==="timeout"?"Timed out":"Error"))+'</div>').join("")+'</div>':'')+
  '<button class="btn" id="probe">'+icon("bolt")+'Run live probe</button>');
}
function uptimeCard(d){
 const u=d.uptime,tools='<div class="seg" id="urng"><button data-r="24" class="'+(upRange===24?"on":"")+'">24 h</button><button data-r="168" class="'+(upRange===168?"on":"")+'">7 d</button></div>';
 const sub="Automated health check every 10 minutes: bots reachable, webhook delivery, database and AI quota.";
 if(!u||u.error||!u.checks.length)return panel("01","timeline","Uptime",sub,'<div class="empty">'+icon("hourglass_empty")+(u&&u.error?esc(u.error):'Collecting data: the first check runs within 10 minutes of deploy.')+'</div>',tools);
 const out24=u.outages.filter(o=>(o.end||Date.now())>=Date.now()-864e5).length;
 return panel("01","timeline","Uptime",sub,'<div class="chart" id="upt"></div><div class="legend"><span><i style="background:var(--good)"></i>Operational</span><span><i style="background:var(--warning)"></i>Degraded</span><span><i style="background:var(--serious)"></i>Needs attention</span><span><i style="background:var(--critical)"></i>Outage</span><span><i style="background:var(--h0);outline:1px solid var(--line)"></i>No check recorded</span></div>'+
  '<div class="stats upstats"><div><b>'+pctf(u.uptime24h)+'</b><span>Uptime, last 24 h</span></div><div><b>'+pctf(u.uptime7d)+'</b><span>Uptime, last 7 days</span></div><div><b>'+out24+'</b><span>Outage'+(out24===1?"":"s")+', last 24 h</span></div></div>',tools);
}
function incidentsCard(d){
 const outs=(d.uptime&&d.uptime.outages)||[];
 const outHtml=outs.map(o=>'<div class="item">'+chip(o.level,o.end?(o.level==="critical"?"Outage":"Degraded"):"Ongoing")+'<div class="t"><b>'+new Date(o.start).toLocaleString([], {weekday:"short",month:"short",day:"numeric",hour:"2-digit",minute:"2-digit"})+(o.end?' – '+new Date(o.end).toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"})+' · '+dur(o.end-o.start):' · ongoing for '+dur(Date.now()-o.start))+'</b><span>'+esc(o.reasons.join(" · ")||"Health check failed")+'</span></div>'+(o.alerted?'<span class="chip">'+icon("notifications")+'Alert sent</span>':'')+'</div>').join("");
 const repHtml=d.incidents.map(i=>'<div class="item">'+chip(ST[i.state][0],ST[i.state][1])+'<div class="t"><b>'+esc(i.kind)+' · '+new Date(i.ts).toLocaleString([], {weekday:"short",hour:"2-digit",minute:"2-digit"})+'</b><span>'+esc(i.note||(i.state==="cut_off"?"Platform time limit reached before the reply was sent":"No reason recorded"))+'</span></div></div>').join("");
 return panel("02","report","Incident log","Service outages from health checks, plus failed or interrupted interactions, last 7 days.",
  outs.length||d.incidents.length?'<div class="list">'+outHtml+repHtml+'</div>':'<div class="empty">'+icon("task_alt")+'Zero incidents in the last 7 days.</div>');
}
function heatCard(){return panel("01","calendar_view_week","Engagement","Interactions by weekday and hour, last 7 days (IST).",'<div class="chart" id="heat"></div>')}
function commCard(d){
 const c=d.community;
 if(!c||c.error)return panel("02","groups","Community","",'<div class="empty">'+icon("error")+esc(c?c.error:"Database unavailable")+'</div>');
 return panel("02","groups","Community","Member profiles and conversational memory.",'<div class="stats">'+
  '<div><b>'+c.members+'</b><span>Profiles</span></div><div><b>'+c.nicknames+'</b><span>Nicknames set</span></div><div><b>'+c.birthdays+'</b><span>Birthdays on file</span></div><div><b>'+c.memoryMessages+'</b><span>Messages in memory</span></div></div>'+
  '<div class="item" style="margin-top:10px"><div class="av">'+icon("cake")+'</div><div class="t">'+
  (c.nextBirthday?'<b>'+esc(c.nextBirthday.name)+'</b><span>Next birthday · '+esc(c.nextBirthday.date)+' · '+(c.nextBirthday.inDays===0?"today 🎉":"in "+c.nextBirthday.inDays+" day"+(c.nextBirthday.inDays===1?"":"s"))+'</span>':'<b>No birthdays yet</b><span>Members add theirs with /birthday DD-MM</span>')+'</div></div>');
}
function memeCard(){
 const L=memeList,n=L?L.added:0,b=L?L.builtIn:0;
 const tools=L?'<span class="chip">'+icon("inventory_2")+b+' built-in</span><span class="chip">'+icon("group")+n+' added</span>':'';
 const sub="Paste memes (one per line). AI fills in the movie, language and moods. Saved memes work instantly, no deploy. Friends can also add from Telegram with /meme.";
 let h='<textarea id="mtxt" class="mtxt" rows="5" placeholder="Thaggedhe Le - when someone refuses to back down&#10;Kurchi Madathapetti&#10;This is fine - pretending everything is ok">'+esc(memeDraft)+'</textarea>'+
  '<div class="tools" style="margin:10px 0 4px"><button class="btn" id="mtag"'+(memeBusy?' disabled':'')+'>'+icon("auto_awesome")+(memeBusy==="tag"?'Tagging…':'Auto-tag with AI')+'</button><span class="small muted">Up to 50 at a time · optional " - when to use it"</span></div>';
 if(memePrev&&memePrev.length){
  h+='<div class="scroll" style="max-height:420px;margin-top:12px"><table><tr><th>Meme</th><th>Source</th><th>Lang</th><th>Moods</th><th>When</th><th></th></tr>'+
   memePrev.map((m,i)=>'<tr><td><b>'+esc(m.line)+'</b>'+(m.tagged?'':'<div class="small" style="color:var(--warning)">AI unavailable, keyword guess</div>')+'</td><td class="small">'+esc(m.source)+'</td><td class="tm">'+esc(m.lang)+'</td><td>'+m.moods.map(x=>'<span class="mood">'+esc(x)+'</span>').join(" ")+'</td><td class="small muted">'+esc(m.when)+'</td><td><button class="ib" data-mx="'+i+'" title="Drop" aria-label="Drop this meme">'+icon("close")+'</button></td></tr>').join("")+'</table></div>'+
   '<div class="tools" style="margin-top:12px"><button class="btn" id="msave"'+(memeBusy?' disabled':'')+'>'+icon("save")+(memeBusy==="save"?'Saving…':'Save '+memePrev.length+' meme'+(memePrev.length===1?'':'s'))+'</button><button class="fchip" id="mclear">Discard</button></div>';
 }
 const items=(L&&L.items)||[];
 h+='<h3 class="mh">Recently added</h3>'+(items.length?'<div class="scroll" style="max-height:360px"><table><tr><th>Meme</th><th>Moods</th><th>Added by</th><th class="n">When</th><th></th></tr>'+
  items.slice(0,100).map(m=>'<tr><td>'+esc(m.line)+'<div class="small muted">'+esc(m.source||"")+' · '+esc(m.lang)+'</div></td><td>'+String(m.moods).split(" ").map(x=>'<span class="mood">'+esc(x)+'</span>').join(" ")+'</td><td class="small">'+esc(m.added_by_name||"dashboard")+'</td><td class="n tm">'+ago(m.ts)+'</td><td><button class="ib" data-md="'+m.id+'" title="Delete" aria-label="Delete meme">'+icon("delete")+'</button></td></tr>').join("")+'</table></div>'
  :'<div class="empty">'+icon("hourglass_empty")+(L?'None yet. Paste some above, or use /meme in the group.':'Loading…')+'</div>');
 return panel("03","theater_comedy","Meme bank",sub,h,tools);
}
function renderMemes(){const box=$("#memes");if(!box)return;box.innerHTML=memeCard();wireMemes()}
function wireMemes(){
 const t=$("#mtxt");if(t)t.oninput=()=>{memeDraft=t.value};
 on("mtag",async()=>{if(!memeDraft.trim())return snack("Paste at least one meme first");memeBusy="tag";renderMemes();
  const r=await api("/api/memes/tag",{method:"POST",headers:{authorization:"Bearer "+key,"content-type":"application/json"},body:JSON.stringify({text:memeDraft})});
  const j=r&&await r.json().catch(()=>null);memeBusy=null;
  if(!j||j.error){snack("Tagging failed: "+((j&&j.error)||"no response"));return renderMemes()}
  memePrev=j.items;renderMemes();snack("Tagged "+j.items.length+" · check and save")});
 on("mclear",()=>{memePrev=null;renderMemes()});
 on("msave",async()=>{memeBusy="save";renderMemes();
  const r=await api("/api/memes",{method:"POST",headers:{authorization:"Bearer "+key,"content-type":"application/json"},body:JSON.stringify({items:memePrev})});
  const j=r&&await r.json().catch(()=>null);memeBusy=null;
  if(!j||j.error){snack("Save failed: "+((j&&j.error)||"no response"));return renderMemes()}
  memePrev=null;memeDraft="";snack("Saved "+j.added+" meme"+(j.added===1?"":"s")+(j.skipped.length?" · "+j.skipped.length+" already known":""));await loadMemes()});
 document.querySelectorAll("[data-mx]").forEach(b=>b.onclick=()=>{memePrev.splice(+b.dataset.mx,1);if(!memePrev.length)memePrev=null;renderMemes()});
 document.querySelectorAll("[data-md]").forEach(b=>b.onclick=async()=>{if(!confirm("Delete this meme from the bank?"))return;
  const r=await api("/api/memes?id="+b.dataset.md,{method:"DELETE"});const j=r&&await r.json().catch(()=>null);snack(j&&j.removed?"Meme deleted":"Delete failed");await loadMemes()});
}
async function loadMemes(){const r=await api("/api/memes");const j=r&&r.ok&&await r.json().catch(()=>null);if(j&&!j.error)memeList=j;renderMemes()}
function crewCard(d){
 const c=d.community,all=(c&&c.people)||[];
 const sub="Nicknames and birthdays members set with /nick and /birthday.";
 if(!all.length)return panel("03","badge","Members",sub,'<div class="empty">'+icon("group_add")+'No members yet. They appear once someone uses /nick or /birthday.</div>');
 const soon=all.filter(p=>p.inDays!=null).slice(0,4);
 const when=(n)=>n===0?'TODAY':n===1?'TOMORROW':n+'<small>DAYS</small>';
 const strip=soon.length?'<div class="bdays">'+soon.map(p=>'<div class="bd'+(p.inDays===0?" today":"")+'"><div class="cd">'+(p.inDays===0?'🎂 TODAY':when(p.inDays))+'</div><b>'+esc(p.nickname||p.name)+'</b><span>'+esc(p.birthday)+(p.nickname?' · '+esc(p.name):'')+'</span></div>').join("")+'</div>':'';
 const rows=all.filter(p=>crewF==="all"||(crewF==="bday"?p.birthday:p.nickname));
 const tools=[["all","All · "+all.length],["bday","Birthdays · "+all.filter(p=>p.birthday).length],["nick","Nicknames · "+all.filter(p=>p.nickname).length]].map(([v,l])=>'<button class="fchip'+(crewF===v?" on":"")+'" data-cf="'+v+'">'+l+'</button>').join("");
 return panel("03","badge","Members",sub,strip+'<div class="scroll" id="crew" style="max-height:380px"><table><tr><th>Member</th><th>Nickname</th><th>Birthday</th><th class="n">In</th></tr>'+
  rows.map(p=>'<tr><td>'+esc(p.name)+'</td><td>'+(p.nickname?'<span class="nick">'+esc(p.nickname)+'</span>':'<span class="muted">–</span>')+'</td><td class="tm">'+(p.birthday?esc(p.birthday):'<span class="muted">–</span>')+'</td><td class="n">'+(p.inDays==null?'<span class="muted">–</span>':p.inDays===0?'<b style="color:var(--red)">Today 🎂</b>':p.inDays===1?'1 day':p.inDays+' days')+'</td></tr>').join("")+
  '</table>'+(rows.length?'':'<div class="empty">'+icon("inbox")+'Nobody here for this filter.</div>')+'</div>',tools);
}
function activityCard(d){
 const rows=d.recent.filter(e=>filter==="all"||(filter==="ok"?e.state==="sent":e.state!=="sent"));
 return panel("04","list_alt","Activity ledger","Latest interactions with timing breakdown. Message content is never stored.",
  '<div class="scroll"><table><tr><th>Time</th><th>Type</th><th>Outcome</th><th class="n">Total</th><th class="n">AI</th><th class="n">Telegram</th><th>Model / detail</th></tr>'+
  rows.slice(0,100).map(e=>'<tr><td class="tm">'+new Date(e.ts).toLocaleString([], {month:"short",day:"numeric",hour:"2-digit",minute:"2-digit"})+'</td><td>'+esc(e.kind)+'</td><td>'+chip(ST[e.state][0],ST[e.state][1])+'</td><td class="n">'+secs(e.totalMs)+'</td><td class="n">'+secs(e.llmMs)+'</td><td class="n">'+secs(e.deliveryMs)+'</td><td class="small">'+esc(e.model||"")+(e.fallback?'<div class="muted">failover after '+esc(e.fallback)+'</div>':'')+(e.note?'<div class="muted">'+esc(e.note)+'</div>':'')+'</td></tr>').join("")+
  '</table>'+(rows.length?'':'<div class="empty">'+icon("inbox")+'Nothing to show for this filter.</div>')+'</div>',
  [["all","All"],["ok","Delivered"],["bad","Issues"]].map(([v,l])=>'<button class="fchip'+(filter===v?" on":"")+'" data-f="'+v+'">'+l+'</button>').join(""));
}
const on=(id,fn)=>{const e=$("#"+id);if(e)e.onclick=fn};
function wire(){
 on("ref",()=>{load();snack("Refreshed")});
 on("out",()=>{localStorage.removeItem("botHealthKey");key="";data=null;login()});
 on("thm",()=>{const t=theme()==="dark"?"light":"dark";localStorage.setItem("hbTheme",t);document.documentElement.dataset.theme=t;render()});
 $("#auto").onchange=(e)=>{auto=e.target.checked;localStorage.setItem("hbAuto",auto?"1":"0");snack(auto?"Live updates on":"Live updates paused");render()};
 on("exp",exportCsv);
 on("probe",async(e)=>{const b=e.currentTarget;b.disabled=true;b.lastChild.textContent="Probing…";await load(true);snack("Live probe complete")});
 const t=$("#test");if(t)t.onclick=async()=>{t.disabled=true;const r=await api("/api/alert-test",{method:"POST"});const j=r&&await r.json().catch(()=>null);snack(j&&j.ok?"Test alert sent to Telegram":"Alert failed: "+(j&&j.error||"no response"));t.disabled=false};
 document.querySelectorAll("[data-t]").forEach(b=>b.onclick=()=>{tab=b.dataset.t;localStorage.setItem("hbTab",tab);render(true);scrollTo(0,0)});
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
const TX='font-family="JetBrains Mono,monospace" font-size="10" fill="var(--mut)"';
function axis(W,L,R,T,ph,max,step,fmt){let g="";for(let v=0;v<=max+1e-9;v+=step){const y=T+ph-(v/max)*ph;g+='<line x1="'+L+'" x2="'+(W-R)+'" y1="'+y+'" y2="'+y+'" stroke="var(--grid)"/><text x="'+(L-8)+'" y="'+(y+4)+'" text-anchor="end" '+TX+'>'+fmt(v)+'</text>'}return g}
function bar(x,y0,w,h,fill){const r=Math.min(3,w/2,h);return '<path d="M'+x+','+y0+' V'+(y0-h+r)+' q0,-'+r+' '+r+',-'+r+' H'+(x+w-r)+' q'+r+',0 '+r+','+r+' V'+y0+' Z" fill="'+fill+'"/>'}
function drawMain(){
 const box=$("#chart"),leg=$("#leg");if(!box)return;const W=box.clientWidth||900,H=240,L=52,R=8,T=12,B=28,pw=W-L-R,ph=H-T-B;let g="";
 if(view==="time"){
  leg.innerHTML='';
  const pts=data.recent.filter(e=>e.ts>=Date.now()-range*3600e3&&e.kind!=="birthday_run").reverse();
  if(!pts.length){box.innerHTML='<div class="empty">'+icon("hourglass_empty")+'No interactions in this period yet.</div>';return}
  const max=Math.max(5000,...pts.map(e=>e.totalMs||0))*1.12;const step=[1000,2000,5000,10000,15000,30000,60000].find(s=>max/s<=5)||60000;
  g+=axis(W,L,R,T,ph,max,step,(v)=>v?secs(v):"0");const slot=pw/pts.length,bw=Math.max(3,Math.min(24,slot-2)),y0=T+ph;
  pts.forEach((e,i)=>{const cx=L+(i+.5)*slot;if(e.state==="sent"||e.state==="running"){const h=Math.max(2,((e.totalMs||0)/max)*ph);g+=bar(cx-bw/2,y0,bw,h,"var(--s1)")}
   else g+='<text x="'+cx+'" y="'+(y0-6)+'" text-anchor="middle" font-size="13" font-weight="700" fill="'+(e.state==="failed"?"var(--critical)":"var(--serious)")+'">'+(e.state==="failed"?"✕":"▲")+'</text>';
   g+='<rect data-i="'+i+'" x="'+(cx-Math.max(bw,12)/2)+'" y="'+T+'" width="'+Math.max(bw,12)+'" height="'+ph+'" fill="transparent"/>'});
  const n=Math.min(Math.max(2,Math.floor(pw/110)),6,pts.length);for(let k=0;k<n;k++){const i=Math.round(k*(pts.length-1)/Math.max(1,n-1));g+='<text x="'+(L+(i+.5)*slot)+'" y="'+(H-8)+'" text-anchor="middle" '+TX+'>'+new Date(pts[i].ts).toLocaleString([], range>24?{month:"short",day:"numeric"}:{hour:"2-digit",minute:"2-digit"})+'</text>'}
  g+='<line x1="'+L+'" x2="'+(W-R)+'" y1="'+y0+'" y2="'+y0+'" stroke="var(--axis)"/>';
  box.innerHTML='<svg viewBox="0 0 '+W+' '+H+'" height="'+H+'" role="img" aria-label="Response time per interaction">'+g+'</svg>';
  box.querySelector("svg").onmousemove=(ev)=>{const i=ev.target.dataset&&ev.target.dataset.i;if(i==null)return hideTip();const e=pts[i];showTip(ev,'<b>'+new Date(e.ts).toLocaleString()+'</b><br>'+esc(e.kind)+' · '+ST[e.state][1]+'<br>Total '+secs(e.totalMs)+' · AI '+secs(e.llmMs)+' · Telegram '+secs(e.deliveryMs)+(e.model?'<br>'+esc(e.model):''))};
 } else {
  const days=data.daily;const tot=days.map(x=>x.sent+x.failed+x.cutOff);const max=Math.max(4,...tot)*1.15;const st=[1,2,5,10,20,50,100,200,500].find(s=>max/s<=5)||1000;
  g+=axis(W,L,R,T,ph,max,st,(v)=>String(Math.round(v)));const slot=pw/days.length,bw=Math.min(52,slot*.5),y0=T+ph;
  days.forEach((x,i)=>{const cx=L+(i+.5)*slot;let y=y0;const segs=[["sent","var(--s1)"],["failed","var(--critical)"],["cutOff","var(--serious)"]].filter(([k])=>x[k]>0);
   segs.forEach(([k,c],j)=>{const h=Math.max(3,(x[k]/max)*ph);g+=j===segs.length-1?bar(cx-bw/2,y,bw,h,c):'<rect x="'+(cx-bw/2)+'" y="'+(y-h+2)+'" width="'+bw+'" height="'+(h-2)+'" fill="'+c+'"/>';y-=h});
   g+='<text x="'+cx+'" y="'+(H-8)+'" text-anchor="middle" '+TX+'>'+new Date(x.date+"T00:00:00").toLocaleDateString([], {weekday:"short",day:"numeric"})+'</text>';
   if(tot[i])g+='<text x="'+cx+'" y="'+(y-6)+'" text-anchor="middle" font-family="JetBrains Mono,monospace" font-size="11" fill="var(--txt)">'+tot[i]+'</text>';
   g+='<rect data-i="'+i+'" x="'+(cx-slot/2)+'" y="'+T+'" width="'+slot+'" height="'+ph+'" fill="transparent"/>'});
  g+='<line x1="'+L+'" x2="'+(W-R)+'" y1="'+y0+'" y2="'+y0+'" stroke="var(--axis)"/>';
  box.innerHTML='<svg viewBox="0 0 '+W+' '+H+'" height="'+H+'" role="img" aria-label="Daily interactions by outcome">'+g+'</svg>';
  leg.innerHTML='<div class="legend"><span><i style="background:var(--s1)"></i>Delivered</span><span><i style="background:var(--critical)"></i>Failed</span><span><i style="background:var(--serious)"></i>Cut off</span></div>';
  box.querySelector("svg").onmousemove=(ev)=>{const i=ev.target.dataset&&ev.target.dataset.i;if(i==null)return hideTip();const x=days[i];showTip(ev,'<b>'+new Date(x.date+"T00:00:00").toLocaleDateString([], {weekday:"long",month:"short",day:"numeric"})+'</b><br>Delivered '+x.sent+' · Failed '+x.failed+' · Cut off '+x.cutOff)};
 }
 box.querySelector("svg").onmouseleave=hideTip;
}
function drawHeat(){
 const box=$("#heat");if(!box)return;const W=box.clientWidth||500,L=36,T=4,R=4,cw=(W-L-R)/24,ch=Math.max(16,Math.min(26,cw*1.1)),H=T+ch*7+22;const days=["Mon","Tue","Wed","Thu","Fri","Sat","Sun"];
 const max=Math.max(1,...data.heat.flat());const lvl=(v)=>v===0?0:Math.min(6,1+Math.floor((v/max)*5.999));let g="";
 data.heat.forEach((row,d)=>{g+='<text x="'+(L-6)+'" y="'+(T+d*ch+ch/2+4)+'" text-anchor="end" '+TX+'>'+days[d]+'</text>';
  row.forEach((v,h)=>{g+='<rect data-d="'+d+'" data-h="'+h+'" x="'+(L+h*cw+1)+'" y="'+(T+d*ch+1)+'" width="'+(cw-2)+'" height="'+(ch-2)+'" rx="2" fill="var(--h'+lvl(v)+')"/>'})});
 [0,6,12,18,23].forEach(h=>g+='<text x="'+(L+h*cw+cw/2)+'" y="'+(H-6)+'" text-anchor="middle" '+TX+'>'+(h===0?"12a":h<12?h+"a":h===12?"12p":(h-12)+"p")+'</text>');
 box.innerHTML='<svg viewBox="0 0 '+W+' '+H+'" height="'+H+'" role="img" aria-label="Interactions by weekday and hour">'+g+'</svg><div class="legend"><span>Fewer</span>'+[0,1,2,3,4,5,6].map(i=>'<i style="background:var(--h'+i+');margin:0"></i>').join(" ")+'<span>More</span><span style="margin-left:auto">Peak: '+max+' in one hour</span></div>';
 const svg=box.querySelector("svg");svg.onmousemove=(ev)=>{const t=ev.target.dataset;if(!t||t.d==null)return hideTip();const v=data.heat[t.d][t.h];showTip(ev,'<b>'+days[t.d]+' '+String(t.h).padStart(2,"0")+':00 IST</b><br>'+v+' interaction'+(v===1?"":"s"))};svg.onmouseleave=hideTip;
}
function drawSparks(){
 if(!usage||!usage.models)return;
 document.querySelectorAll(".spark").forEach(box=>{const m=usage.models[box.dataset.m];if(!m)return;const W=box.clientWidth||340,H=56,B=14,ph=H-B-2,slot=W/24,bw=Math.max(2,slot-2),max=Math.max(1,...m.hourly);let g="";
  m.hourly.forEach((v,i)=>{const x=i*slot+1;g+=v?bar(x,H-B,bw,Math.max(2,v/max*ph),"var(--s1)"):'<rect x="'+x+'" y="'+(H-B-2)+'" width="'+bw+'" height="2" rx="1" fill="var(--grid)"/>';g+='<rect data-i="'+i+'" x="'+(i*slot)+'" y="0" width="'+slot+'" height="'+H+'" fill="transparent"/>'});
  g+='<text x="0" y="'+(H-2)+'" '+TX+'>24 h ago</text><text x="'+W+'" y="'+(H-2)+'" text-anchor="end" '+TX+'>now · peak '+max+'/h</text>';
  box.innerHTML='<svg viewBox="0 0 '+W+' '+H+'" height="'+H+'" role="img" aria-label="Calls per hour, last 24 hours">'+g+'</svg>';
  const svg=box.querySelector("svg");svg.onmousemove=(ev)=>{const i=ev.target.dataset&&ev.target.dataset.i;if(i==null)return hideTip();const t0=usage.windowStart+i*3600e3;showTip(ev,'<b>'+new Date(t0).toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"})+' – '+new Date(t0+3600e3).toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"})+'</b><br>'+m.hourly[i]+' call'+(m.hourly[i]===1?"":"s")+' to '+esc(m.model))};svg.onmouseleave=hideTip});
}
function drawUptime(){
 const box=$("#upt");if(!box||!data.uptime)return;const now=Date.now(),span=upRange*3600e3,from=now-span,slot=10*60e3,n=Math.round(span/slot);
 const W=box.clientWidth||900,H=58,B=16,cw=W/n,cells=Array(n).fill(null),rk={good:0,warning:1,serious:2,critical:3};
 for(const c of data.uptime.checks){if(c.ts<from)continue;const i=Math.min(n-1,Math.floor((c.ts-from)/slot));if(!cells[i]||rk[c.status]>rk[cells[i].status])cells[i]=c}
 let g="";cells.forEach((c,i)=>{g+='<rect data-i="'+i+'" x="'+(i*cw)+'" y="2" width="'+Math.max(1,cw-(cw>4?1:0))+'" height="'+(H-B-4)+'" rx="'+(cw>6?2:0)+'" fill="'+(c?DOT[c.status]:"var(--h0)")+'"/>'});
 const step=upRange===24?6*3600e3:864e5;for(let tt=from;tt<=now+1;tt+=step){const x=(tt-from)/span*W;g+='<text x="'+Math.min(W-2,Math.max(2,x))+'" y="'+(H-2)+'" text-anchor="'+(x<20?"start":x>W-20?"end":"middle")+'" '+TX+'>'+(tt>=now-6e4?"now":new Date(tt).toLocaleString([], upRange===24?{hour:"2-digit",minute:"2-digit"}:{weekday:"short",day:"numeric"}))+'</text>'}
 box.innerHTML='<svg viewBox="0 0 '+W+' '+H+'" height="'+H+'" role="img" aria-label="Health check results over time">'+g+'</svg>';
 const svg=box.querySelector("svg");svg.onmousemove=(ev)=>{const i=ev.target.dataset&&ev.target.dataset.i;if(i==null)return hideTip();const c=cells[i];showTip(ev,'<b>'+new Date(c?c.ts:from+i*slot).toLocaleString([], {weekday:"short",hour:"2-digit",minute:"2-digit"})+'</b><br>'+(c?LV[c.status][1]+(c.problems.length?'<br>'+c.problems.map(esc).join("<br>"):''):'No check recorded'))};svg.onmouseleave=hideTip;
}
async function loadUsage(){
 if(!key||!data)return;const r=await api("/api/usage");if(!r||!r.ok)return;const u=await r.json().catch(()=>null);if(!u||u.error)return;
 usage=u;usageAt=Date.now();const q=$("#quota");if(q){q.innerHTML=quotaCard();drawSparks()}
 const mb=$("#msgs"),cf=$("#cf");if(mb){mb.innerHTML=msgCard();drawMsgs()}if(cf)cf.innerHTML=cfCard();
}
addEventListener("resize",()=>{if(data){drawMain();drawHeat();drawSparks();drawUptime();drawMsgs()}});
load();setInterval(tickClock,1000);
setInterval(()=>{if(!key||!auto||document.visibilityState!=="visible"||(document.activeElement&&document.activeElement.id==="mtxt")||memePrev)return;if(Date.now()-lastLoad>55000)load();else if(Date.now()-usageAt>14000)loadUsage()},5000);
</script></body></html>`;
