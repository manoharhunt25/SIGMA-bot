// HUNT's BOTS — health dashboard page (Material Design 3 look). Holds no data itself:
// it asks /api/health with the dashboard key the visitor enters (kept in their browser).
export const DASHBOARD_HTML = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>HUNT's BOTS · Health</title>
<meta name="robots" content="noindex">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Roboto+Flex:opsz,wght@8..144,400;8..144,500;8..144,600;8..144,700&family=Material+Symbols+Rounded:opsz,wght,FILL,GRAD@24,400,1,0&display=swap" rel="stylesheet">
<style>
:root{
 --primary:#4355b9;--on-primary:#fff;--primary-container:#dee0ff;--on-primary-container:#00105c;
 --secondary-container:#e0e1f9;--on-secondary-container:#181a2c;--tertiary:#77536d;--tertiary-container:#ffd7f1;--on-tertiary-container:#2d1228;
 --surface:#fbf8ff;--surface-low:#f5f2fa;--surface-c:#efedf4;--surface-high:#e9e7ef;--surface-card:#fff;
 --on-surface:#1b1b21;--on-surface-variant:#46464f;--outline:#767680;--outline-variant:#c6c5d0;
 --s1:#257de0;--grid:#e7e7e7;--axis:#c2c2c2;
 --good:#0aac23;--warning:#fbb315;--serious:#f18a59;--critical:#dc3c3d;
 --h0:#efedf4;--h1:#cce3fd;--h2:#9dc8f7;--h3:#6aabf1;--h4:#338ced;--h5:#2370cd;--h6:#1757ac;
 --hero:linear-gradient(120deg,#4355b9 0%,#6a4ce2 55%,#9c4f96 100%);
 --e1:0 1px 2px rgba(0,0,0,.08),0 1px 3px 1px rgba(0,0,0,.05);--e2:0 1px 2px rgba(0,0,0,.1),0 2px 6px 2px rgba(0,0,0,.06);
 color-scheme:light}
:root[data-theme=dark]{
 --primary:#bac3ff;--on-primary:#08218a;--primary-container:#293ca0;--on-primary-container:#dee0ff;
 --secondary-container:#43465a;--on-secondary-container:#e0e1f9;--tertiary:#e6bad7;--tertiary-container:#5d3c55;--on-tertiary-container:#ffd7f1;
 --surface:#121318;--surface-low:#1b1b21;--surface-c:#1f1f25;--surface-high:#2a292f;--surface-card:#1b1b21;
 --on-surface:#e4e1e9;--on-surface-variant:#c6c5d0;--outline:#90909a;--outline-variant:#46464f;
 --s1:#338ced;--grid:#303030;--axis:#474747;
 --h0:#2a292f;--h1:#0e3d7e;--h2:#0f4a96;--h3:#1757ac;--h4:#2370cd;--h5:#338ced;--h6:#6aabf1;
 --hero:linear-gradient(120deg,#293ca0 0%,#4a35a8 55%,#6e3767 100%);
 color-scheme:dark}
*{box-sizing:border-box}
body{margin:0;background:var(--surface);color:var(--on-surface);font:14px/1.45 "Roboto Flex",Roboto,system-ui,-apple-system,"Segoe UI",sans-serif;-webkit-font-smoothing:antialiased}
.ms{font-family:"Material Symbols Rounded";font-weight:normal;font-style:normal;font-size:20px;line-height:1;display:inline-block;-webkit-font-feature-settings:"liga";font-feature-settings:"liga";user-select:none;vertical-align:middle}
.bar{position:sticky;top:0;z-index:5;background:color-mix(in srgb,var(--surface) 88%,transparent);backdrop-filter:blur(10px);border-bottom:1px solid var(--outline-variant)}
.bar .in{max-width:1200px;margin:0 auto;padding:10px 20px;display:flex;align-items:center;gap:14px}
.logo{width:38px;height:38px;border-radius:12px;background:var(--hero);display:grid;place-items:center;color:#fff;box-shadow:var(--e1)}
.brand b{display:block;font-size:18px;font-weight:700;letter-spacing:.06em}.brand span{font-size:12px;color:var(--on-surface-variant)}
.sp{flex:1}
.ib{width:40px;height:40px;border-radius:20px;border:0;background:transparent;color:var(--on-surface-variant);cursor:pointer;display:grid;place-items:center}
.ib:hover{background:var(--surface-high)}
.switch{display:flex;align-items:center;gap:8px;font-size:12px;color:var(--on-surface-variant);cursor:pointer}
.switch input{appearance:none;width:40px;height:24px;border-radius:12px;background:var(--surface-high);border:2px solid var(--outline);position:relative;cursor:pointer;margin:0;transition:.2s}
.switch input::after{content:"";position:absolute;top:3px;left:3px;width:14px;height:14px;border-radius:50%;background:var(--outline);transition:.2s}
.switch input:checked{background:var(--primary);border-color:var(--primary)}.switch input:checked::after{left:19px;background:var(--on-primary);width:16px;height:16px;top:2px}
main{max-width:1200px;margin:0 auto;padding:20px 20px 48px}
.hero{background:var(--hero);color:#fff;border-radius:28px;padding:24px 28px;display:flex;gap:24px;align-items:center;flex-wrap:wrap;box-shadow:var(--e2);margin-bottom:20px;position:relative;overflow:hidden}
.hero::after{content:"";position:absolute;right:-60px;top:-80px;width:280px;height:280px;border-radius:50%;background:rgba(255,255,255,.07)}
.ring{width:72px;height:72px;border-radius:50%;display:grid;place-items:center;background:rgba(255,255,255,.16);flex:none}
.ring .ms{font-size:40px}
.hero h1{margin:0;font-size:26px;font-weight:600}.hero p{margin:4px 0 0;opacity:.9}
.hero .stat{margin-left:auto;text-align:right;position:relative;z-index:1}.hero .stat b{display:block;font-size:40px;font-weight:700;line-height:1.1;font-variant-numeric:tabular-nums}
.hero ul{margin:8px 0 0;padding:0;list-style:none}.hero li{display:flex;gap:6px;align-items:center;margin:3px 0}
.dot{width:10px;height:10px;border-radius:50%;display:inline-block;flex:none;box-shadow:0 0 0 2px rgba(255,255,255,.85)}
.kpis{display:grid;grid-template-columns:repeat(6,1fr);gap:12px;margin-bottom:20px}@media (max-width:1100px){.kpis{grid-template-columns:repeat(3,1fr)}}@media (max-width:560px){.kpis{grid-template-columns:repeat(2,1fr)}}
.kpi{background:var(--surface-card);border-radius:20px;padding:16px;box-shadow:var(--e1);display:flex;gap:12px;align-items:flex-start}
.kpi .ic .ms{font-size:22px}.kpi .ic{width:40px;height:40px;border-radius:12px;display:grid;place-items:center;flex:none;background:var(--primary-container);color:var(--on-primary-container)}
.kpi:nth-child(3n+2) .ic{background:var(--secondary-container);color:var(--on-secondary-container)}
.kpi:nth-child(3n) .ic{background:var(--tertiary-container);color:var(--on-tertiary-container)}
.kpi b{display:block;font-size:24px;font-weight:600;font-variant-numeric:tabular-nums;line-height:1.2}.kpi span{font-size:12px;color:var(--on-surface-variant)}
.card{background:var(--surface-card);border-radius:24px;padding:20px;box-shadow:var(--e1);margin-bottom:16px;min-width:0}
.card h2{margin:0 0 4px;font-size:16px;font-weight:600;display:flex;align-items:center;gap:8px}.card h2 .ms{color:var(--primary)}
.sub{color:var(--on-surface-variant);font-size:12px;margin:0 0 14px}
.g2{display:grid;grid-template-columns:repeat(auto-fit,minmax(340px,1fr));gap:16px}.g2>.card{margin-bottom:0}
.g3{display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:16px;margin-bottom:16px}.g3>.card{margin-bottom:0}
.seg{display:inline-flex;border:1px solid var(--outline);border-radius:20px;overflow:hidden}
.seg button{border:0;background:transparent;color:var(--on-surface);padding:6px 14px;font:inherit;font-weight:500;cursor:pointer;display:flex;gap:4px;align-items:center}
.seg button+button{border-left:1px solid var(--outline)}.seg button.on{background:var(--secondary-container);color:var(--on-secondary-container)}
.tools{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-bottom:12px}
.btn{border:0;border-radius:20px;padding:9px 18px;font:inherit;font-weight:500;cursor:pointer;display:inline-flex;gap:6px;align-items:center;background:var(--primary);color:var(--on-primary)}
.btn.tonal{background:var(--secondary-container);color:var(--on-secondary-container)}.btn.text{background:transparent;color:var(--primary);padding:9px 10px}
.btn:disabled{opacity:.5;cursor:default}.btn:not(:disabled):hover{box-shadow:var(--e1)}
.chip{display:inline-flex;align-items:center;gap:4px;padding:3px 10px 3px 6px;border-radius:8px;font-size:12px;font-weight:500;border:1px solid var(--outline-variant);background:var(--surface-card);color:var(--on-surface);white-space:nowrap}
.chip .ms{font-size:16px}.chip.good .ms{color:var(--good)}.chip.warning .ms{color:#c68a00}.chip.serious .ms{color:var(--serious)}.chip.critical .ms{color:var(--critical)}
:root[data-theme=dark] .chip.warning .ms{color:var(--warning)}
.fchip{border:1px solid var(--outline);background:transparent;color:var(--on-surface);border-radius:8px;padding:5px 12px;font:inherit;font-size:13px;cursor:pointer}
.fchip.on{background:var(--secondary-container);border-color:transparent;color:var(--on-secondary-container)}
.list{display:flex;flex-direction:column;gap:10px}
.item{display:flex;gap:12px;align-items:center;padding:12px;border-radius:16px;background:var(--surface-low)}
.av{width:40px;height:40px;border-radius:50%;display:grid;place-items:center;font-weight:700;color:#fff;background:var(--hero);flex:none}
.item .t{flex:1;min-width:0}.item .t b{display:block}.item .t span{font-size:12px;color:var(--on-surface-variant);display:block;overflow:hidden;text-overflow:ellipsis}
.chain{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-bottom:12px}
.chain .chip{background:var(--surface-low)}
.meter{height:8px;border-radius:4px;background:var(--surface-high);overflow:hidden;margin-top:4px}.meter i{display:block;height:100%;border-radius:4px;background:var(--s1)}
.row{display:flex;justify-content:space-between;gap:8px;align-items:baseline;margin:10px 0 0}.row small{color:var(--on-surface-variant)}
.stats{display:grid;grid-template-columns:1fr 1fr;gap:10px}.stats div{background:var(--surface-low);border-radius:16px;padding:12px}
.stats b{display:block;font-size:22px;font-weight:600;font-variant-numeric:tabular-nums}.stats span{font-size:12px;color:var(--on-surface-variant)}
.chart{position:relative}.chart svg{display:block;width:100%}
.legend{display:flex;gap:14px;flex-wrap:wrap;font-size:12px;color:var(--on-surface-variant);margin-top:6px}.legend i{display:inline-block;width:10px;height:10px;border-radius:3px;margin-right:6px;vertical-align:-1px}
#tip{position:fixed;pointer-events:none;background:var(--surface-high);color:var(--on-surface);border-radius:8px;padding:8px 10px;font-size:12px;box-shadow:var(--e2);display:none;z-index:20;white-space:nowrap}
table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}
th,td{text-align:left;padding:9px 10px;border-bottom:1px solid var(--outline-variant);vertical-align:top}th{font-size:12px;color:var(--on-surface-variant);font-weight:500;position:sticky;top:0;background:var(--surface-card)}
td.n,th.n{text-align:right}tr:hover td{background:var(--surface-low)}
.scroll{max-height:440px;overflow:auto;border-radius:12px}
.muted{color:var(--on-surface-variant)}.small{font-size:12px}
.empty{display:flex;gap:10px;align-items:center;color:var(--on-surface-variant);padding:14px;border-radius:16px;background:var(--surface-low)}
.snack{position:fixed;left:50%;bottom:24px;transform:translateX(-50%) translateY(120px);background:#313036;color:#f3eff7;padding:12px 18px;border-radius:8px;box-shadow:var(--e2);transition:.25s;z-index:30}
.snack.on{transform:translateX(-50%) translateY(0)}
.login{max-width:400px;margin:12vh auto;text-align:center}.login .logo{width:64px;height:64px;border-radius:20px;margin:0 auto 14px}.login .logo .ms{font-size:36px}
.field{position:relative;margin:18px 0 12px;text-align:left}.field input{width:100%;padding:16px 14px 8px;border-radius:4px 4px 0 0;border:0;border-bottom:2px solid var(--outline);background:var(--surface-high);color:var(--on-surface);font:inherit;font-size:16px;outline:none}
.field input:focus{border-bottom-color:var(--primary)}.field label{position:absolute;left:14px;top:4px;font-size:11px;color:var(--primary)}
footer{text-align:center;color:var(--on-surface-variant);font-size:12px;margin-top:24px}
@media (max-width:640px){.hero .stat{margin-left:0;text-align:left}.brand span{display:none}.switch span{display:none}}
</style></head><body><div id="root"></div><div id="tip"></div><div class="snack" id="snack"></div>
<script>
const $=(s,r)=>(r||document).querySelector(s);
const esc=(s)=>String(s==null?"":s).replace(/[&<>"]/g,(c)=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const secs=(ms)=>ms==null?"–":ms<1000?ms+" ms":(ms/1000).toFixed(ms<10000?1:0)+" s";
const pctf=(x)=>x==null?"–":(x>=0.9995?"100":(x*100).toFixed(x>=0.99?1:0))+"%";
const ago=(ts)=>{const m=Math.round((Date.now()-ts)/60000);return m<1?"just now":m<60?m+" min ago":m<1440?Math.round(m/60)+" h ago":Math.round(m/1440)+" d ago"};
const LV={good:["check_circle","Operational"],warning:["error","Degraded"],serious:["warning","Needs attention"],critical:["cancel","Outage"]};
const HERO={good:"All systems operational",warning:"Performance degraded",serious:"Attention required",critical:"Service disruption"};
const ST={sent:["good","Delivered"],failed:["critical","Failed"],cut_off:["serious","Cut off"],running:["warning","In progress"]};
const DOT={good:"var(--good)",warning:"var(--warning)",serious:"var(--serious)",critical:"var(--critical)"};
const chip=(lvl,text)=>'<span class="chip '+lvl+'"><span class="ms">'+LV[lvl][0]+'</span>'+esc(text||LV[lvl][1])+'</span>';
const icon=(n)=>'<span class="ms">'+n+'</span>';
let key=localStorage.getItem("botHealthKey")||"",data=null,auto=localStorage.getItem("hbAuto")!=="0",view="time",range=24,filter="all",lastLoad=0;
const theme=()=>localStorage.getItem("hbTheme")||(matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light");
document.documentElement.dataset.theme=theme();
function snack(t){const s=$("#snack");s.textContent=t;s.classList.add("on");clearTimeout(s._t);s._t=setTimeout(()=>s.classList.remove("on"),3200)}

function login(msg){
 $("#root").innerHTML='<div class="card login"><div class="logo">'+icon("smart_toy")+'</div><h2 style="justify-content:center;font-size:22px;letter-spacing:.06em">HUNT\\'s BOTS</h2><p class="sub">Bot Health &amp; Operations Center</p>'+
 '<div class="field"><label for="k">Dashboard key</label><input id="k" type="password" autocomplete="current-password"></div>'+
 '<button class="btn" id="go" style="width:100%;justify-content:center">'+icon("login")+'Sign in</button><p class="small" style="color:var(--critical);min-height:1em">'+esc(msg||"")+'</p></div>';
 $("#go").onclick=()=>{key=$("#k").value.trim();localStorage.setItem("botHealthKey",key);load()};
 $("#k").onkeydown=(e)=>{if(e.key==="Enter")$("#go").click()};$("#k").focus();
}
async function api(path,opts){return fetch(path,Object.assign({headers:{authorization:"Bearer "+key}},opts||{})).catch(()=>null)}
async function load(probe){
 if(!key)return login();
 const r=await api("/api/health"+(probe?"?probe=1":""));
 if(!r){snack("Can’t reach the bot. Retrying in a minute.");return}
 if(r.status===403){localStorage.removeItem("botHealthKey");key="";return login("That key didn’t work.")}
 const prevAi=data&&data.ai;data=await r.json();if(!probe&&prevAi)data.ai=prevAi;lastLoad=Date.now();render();
}

function render(){
 const d=data,s=d.summary;
 $("#root").innerHTML=
 '<header class="bar"><div class="in"><div class="logo">'+icon("smart_toy")+'</div><div class="brand"><b>HUNT\\'s BOTS</b><span>Bot Health &amp; Operations Center</span></div><div class="sp"></div>'+
 '<label class="switch"><input type="checkbox" id="auto"'+(auto?" checked":"")+'><span>Live</span></label>'+
 '<button class="ib" id="exp" title="Export activity (CSV)">'+icon("download")+'</button>'+
 '<button class="ib" id="thm" title="Toggle theme">'+icon(theme()==="dark"?"light_mode":"dark_mode")+'</button>'+
 '<button class="ib" id="ref" title="Refresh now">'+icon("refresh")+'</button>'+
 '<button class="ib" id="out" title="Sign out">'+icon("logout")+'</button></div></header><main>'+
 hero(d)+kpis(s)+
 '<div class="card"><div class="tools" style="justify-content:space-between"><div><h2>'+icon("monitoring")+'Performance</h2><p class="sub" style="margin:0">'+(view==="time"?"Response time per interaction — from Telegram receipt to reply delivered.":"Daily interaction volume and outcomes, last 7 days (IST).")+'</p></div>'+
 '<div class="tools" style="margin:0">'+(view==="time"?'<div class="seg" id="rng"><button data-r="24" class="'+(range===24?"on":"")+'">24 h</button><button data-r="168" class="'+(range===168?"on":"")+'">7 d</button></div>':'')+
 '<div class="seg" id="view"><button data-v="time" class="'+(view==="time"?"on":"")+'">'+icon("timer")+'Latency</button><button data-v="trend" class="'+(view==="trend"?"on":"")+'">'+icon("bar_chart")+'Volume</button></div></div></div><div class="chart" id="chart"></div><div id="leg"></div></div>'+
 '<div class="g3">'+botsCard(d)+aiCard(d)+commCard(d)+'</div>'+
 '<div class="g2" style="margin-bottom:16px">'+heatCard()+platformCard(d)+'</div>'+
 incidentsCard(d)+activityCard(d)+
 '<footer>HUNT\\'s BOTS · data refreshed '+new Date(d.generatedAt).toLocaleTimeString()+(auto?' · live updates every 60 s':' · live updates paused')+'</footer></main>';
 wire();drawMain();drawHeat();
}
function hero(d){
 const s=d.summary;
 return '<section class="hero"><div class="ring">'+icon(LV[d.status][0])+'</div><div style="position:relative;z-index:1"><h1>'+HERO[d.status]+'</h1>'+
  (d.problems.length?'<ul>'+d.problems.slice(0,4).map(p=>'<li><span class="dot" style="background:'+DOT[p.level]+'"></span>'+esc(p.text)+'</li>').join("")+'</ul>':'<p>No incidents in the last 24 hours. Every health check is passing.</p>')+
  '</div><div class="stat"><b>'+pctf(s.availability7d)+'</b><span>7-day service availability · '+s.replies7d+' interactions</span></div></section>';
}
function kpis(s){
 const k=(ic,v,l)=>'<div class="kpi"><div class="ic">'+icon(ic)+'</div><div><b>'+esc(v)+'</b><span>'+esc(l)+'</span></div></div>';
 return '<div class="kpis">'+k("forum",s.sent+" / "+s.total,"Replies delivered (24 h)")+k("verified",pctf(s.successRate),"Success rate (24 h)")+k("speed",secs(s.p50),"Median response time")+
  k("hourglass_top",secs(s.p95),"95th percentile response")+k("report",s.failed+s.cutOff,"Incidents (24 h)")+k("swap_horiz",secs(s.deliveryP95),"Telegram delivery (p95)")+'</div>';
}
function botsCard(d){
 return '<div class="card"><h2>'+icon("smart_toy")+'Bot fleet</h2><p class="sub">Telegram connectivity and message queues.</p><div class="list">'+d.bots.map(b=>{
  if(!b.ok)return '<div class="item"><div class="av" style="background:var(--critical)">!</div><div class="t"><b>Unreachable bot</b><span>'+esc(b.error)+'</span></div>'+chip("critical","Down")+'</div>';
  let lv="good",tx="Healthy";
  if(b.mode==="webhook"&&b.pending>5){lv="serious";tx=b.pending+" queued"}else if(b.mode==="webhook"&&b.lastError&&b.lastErrorAgoMin<60){lv="serious";tx="Delivery error"}else if(b.mode==="polling"&&b.pending>0){lv="warning";tx=b.pending+" unread"}
  return '<div class="item"><div class="av">'+esc((b.username||"?")[0].toUpperCase())+'</div><div class="t"><b>@'+esc(b.username)+'</b><span>'+(b.mode==="webhook"?"Webhook · Cloudflare":"Polling · local client")+' · '+b.pending+' queued'+(b.lastError?' · last error '+b.lastErrorAgoMin+' min ago':'')+'</span></div>'+chip(lv,tx)+'</div>';
 }).join("")+'</div></div>';
}
function aiCard(d){
 const s=d.summary,tot=Object.values(s.byModel).reduce((a,b)=>a+b,0);
 return '<div class="card"><h2>'+icon("psychology")+'AI engine</h2><p class="sub">Failover chain, model utilisation and live probes.</p><div class="chain">'+
  d.models.map((m,i)=>(i?'<span class="ms muted">arrow_forward</span>':'')+'<span class="chip">'+esc(m.split("/").slice(1).join("/"))+'</span>').join("")+'</div>'+
  (tot?Object.entries(s.byModel).sort((a,b)=>b[1]-a[1]).map(([m,n])=>'<div class="row"><span>'+esc(m.split("/").slice(1).join("/"))+'</span><small>'+n+' · '+Math.round(n/tot*100)+'%</small></div><div class="meter"><i style="width:'+(n/tot*100)+'%"></i></div>').join(""):'<div class="empty">'+icon("hourglass_empty")+'No replies in the last 24 hours.</div>')+
  '<p class="small muted" style="margin:10px 0">'+s.fallbacks+' failover'+(s.fallbacks===1?"":"s")+' to a backup model (24 h).</p>'+
  (d.ai?'<div class="list" style="gap:6px;margin-bottom:10px">'+d.ai.map(a=>'<div class="row" style="margin:0"><span>'+esc(a.model)+'</span>'+(a.ok?chip("good",secs(a.ms)):chip("critical",a.status===429?"Rate limited":a.error==="timeout"?"Timed out":"Error"))+'</div>').join("")+'</div>':'')+
  '<button class="btn tonal" id="probe">'+icon("bolt")+'Run live probe</button></div>';
}
function commCard(d){
 const c=d.community;
 if(!c||c.error)return '<div class="card"><h2>'+icon("groups")+'Community</h2><div class="empty">'+icon("error")+esc(c?c.error:"Database unavailable")+'</div></div>';
 return '<div class="card"><h2>'+icon("groups")+'Community</h2><p class="sub">Member profiles and conversational memory.</p><div class="stats">'+
  '<div><b>'+c.members+'</b><span>Profiles</span></div><div><b>'+c.nicknames+'</b><span>Nicknames set</span></div><div><b>'+c.birthdays+'</b><span>Birthdays on file</span></div><div><b>'+c.memoryMessages+'</b><span>Messages in memory</span></div></div>'+
  '<div class="item" style="margin-top:10px">'+'<div class="av" style="background:var(--tertiary-container);color:var(--on-tertiary-container)">'+icon("cake")+'</div><div class="t">'+
  (c.nextBirthday?'<b>'+esc(c.nextBirthday.name)+'</b><span>Next birthday · '+esc(c.nextBirthday.date)+' · '+(c.nextBirthday.inDays===0?"today 🎉":"in "+c.nextBirthday.inDays+" day"+(c.nextBirthday.inDays===1?"":"s"))+'</span>':'<b>No birthdays yet</b><span>Members add theirs with /birthday DD-MM</span>')+'</div></div></div>';
}
function heatCard(){return '<div class="card"><h2>'+icon("calendar_view_week")+'Engagement heatmap</h2><p class="sub">Interactions by weekday and hour, last 7 days (IST).</p><div class="chart" id="heat"></div></div>'}
function platformCard(d){
 const b=d.birthday,a=d.alerts||{};
 const line=(ic,title,sub,c)=>'<div class="item"><div class="av" style="background:var(--primary-container);color:var(--on-primary-container)">'+icon(ic)+'</div><div class="t"><b>'+title+'</b><span>'+sub+'</span></div>'+c+'</div>';
 return '<div class="card"><h2>'+icon("dns")+'Platform services</h2><p class="sub">Infrastructure, scheduled jobs and alerting.</p><div class="list">'+
  line("database","Cloudflare D1 database",d.db.ok?"Query latency "+secs(d.db.ms):esc(d.db.error),d.db.ok?chip("good","Online"):chip("critical","Offline"))+
  line("cake","Birthday scheduler","Daily at 00:00 IST · "+(b?"last run "+ago(b.ts)+(b.note?" · "+esc(b.note):""):"awaiting first run"),b?chip(ST[b.state][0],b.state==="sent"?"Completed":ST[b.state][1]):chip("good","Scheduled"))+
  line("notifications_active","Telegram alerts",a.enabled?"Checks every 10 min · DMs you on change"+(a.lastSentAt?" · last alert "+ago(a.lastSentAt):""):"Off · set the ALERT_CHAT_ID secret to enable",a.enabled?chip(a.level==="good"?"good":a.level,a.level==="good"?"Armed":"Alerting"):chip("warning","Disabled"))+
  '</div>'+(a.enabled?'<button class="btn text" id="test" style="margin-top:8px">'+icon("send")+'Send test alert</button>':'')+'</div>';
}
function incidentsCard(d){
 return '<div class="card"><h2>'+icon("report")+'Incident log</h2><p class="sub">Failed or interrupted interactions, last 7 days.</p>'+
  (d.incidents.length?'<div class="list">'+d.incidents.map(i=>'<div class="item">'+chip(ST[i.state][0],ST[i.state][1])+'<div class="t"><b>'+esc(i.kind)+' · '+new Date(i.ts).toLocaleString([], {weekday:"short",hour:"2-digit",minute:"2-digit"})+'</b><span>'+esc(i.note||(i.state==="cut_off"?"Platform time limit reached before the reply was sent":"No reason recorded"))+'</span></div></div>').join("")+'</div>':'<div class="empty">'+icon("task_alt")+'Zero incidents in the last 7 days.</div>')+'</div>';
}
function activityCard(d){
 const rows=d.recent.filter(e=>filter==="all"||(filter==="ok"?e.state==="sent":e.state!=="sent"));
 return '<div class="card"><div class="tools" style="justify-content:space-between"><div><h2>'+icon("list_alt")+'Activity ledger</h2><p class="sub" style="margin:0">Latest interactions with timing breakdown. Message content is never stored.</p></div>'+
  '<div class="tools" style="margin:0">'+[["all","All"],["ok","Delivered"],["bad","Issues"]].map(([v,l])=>'<button class="fchip'+(filter===v?" on":"")+'" data-f="'+v+'">'+l+'</button>').join("")+'</div></div>'+
  '<div class="scroll"><table><tr><th>Time</th><th>Type</th><th>Outcome</th><th class="n">Total</th><th class="n">AI</th><th class="n">Telegram</th><th>Model / detail</th></tr>'+
  rows.slice(0,100).map(e=>'<tr><td>'+new Date(e.ts).toLocaleString([], {month:"short",day:"numeric",hour:"2-digit",minute:"2-digit"})+'</td><td>'+esc(e.kind)+'</td><td>'+chip(ST[e.state][0],ST[e.state][1])+'</td><td class="n">'+secs(e.totalMs)+'</td><td class="n">'+secs(e.llmMs)+'</td><td class="n">'+secs(e.deliveryMs)+'</td><td class="small">'+esc(e.model||"")+(e.fallback?'<div class="muted">failover after '+esc(e.fallback)+'</div>':'')+(e.note?'<div class="muted">'+esc(e.note)+'</div>':'')+'</td></tr>').join("")+
  '</table>'+(rows.length?'':'<div class="empty">'+icon("inbox")+'Nothing to show for this filter.</div>')+'</div></div>';
}
function wire(){
 $("#ref").onclick=()=>{load();snack("Refreshed")};
 $("#out").onclick=()=>{localStorage.removeItem("botHealthKey");key="";login()};
 $("#thm").onclick=()=>{const t=theme()==="dark"?"light":"dark";localStorage.setItem("hbTheme",t);document.documentElement.dataset.theme=t;render()};
 $("#auto").onchange=(e)=>{auto=e.target.checked;localStorage.setItem("hbAuto",auto?"1":"0");snack(auto?"Live updates on":"Live updates paused");render()};
 $("#exp").onclick=exportCsv;
 $("#probe").onclick=async(e)=>{e.currentTarget.disabled=true;e.currentTarget.lastChild.textContent="Probing…";await load(true);snack("Live probe complete")};
 const t=$("#test");if(t)t.onclick=async()=>{t.disabled=true;const r=await api("/api/alert-test",{method:"POST"});const j=r&&await r.json().catch(()=>null);snack(j&&j.ok?"Test alert sent to Telegram":"Alert failed: "+(j&&j.error||"no response"));t.disabled=false};
 document.querySelectorAll("#view button").forEach(b=>b.onclick=()=>{view=b.dataset.v;render()});
 document.querySelectorAll("#rng button").forEach(b=>b.onclick=()=>{range=+b.dataset.r;render()});
 document.querySelectorAll("[data-f]").forEach(b=>b.onclick=()=>{filter=b.dataset.f;render()});
}
function exportCsv(){
 const cols=["time","type","outcome","total_ms","ai_ms","telegram_ms","model","failover","note"];
 const q=(v)=>'"'+String(v==null?"":v).replace(/"/g,'""')+'"';
 const lines=[cols.join(",")].concat(data.recent.map(e=>[new Date(e.ts).toISOString(),e.kind,e.state,e.totalMs,e.llmMs,e.deliveryMs,e.model,e.fallback,e.note].map(q).join(",")));
 const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([lines.join("\\n")],{type:"text/csv"}));a.download="hunts-bots-activity.csv";a.click();snack("Exported "+data.recent.length+" rows");
}
const tip=$("#tip");
function showTip(ev,html){tip.innerHTML=html;tip.style.display="block";const w=tip.offsetWidth;tip.style.left=Math.min(ev.clientX+14,innerWidth-w-8)+"px";tip.style.top=(ev.clientY+14)+"px"}
function hideTip(){tip.style.display="none"}
function axis(W,L,R,T,ph,max,step,fmt){let g="";for(let v=0;v<=max+1e-9;v+=step){const y=T+ph-(v/max)*ph;g+='<line x1="'+L+'" x2="'+(W-R)+'" y1="'+y+'" y2="'+y+'" stroke="var(--grid)"/><text x="'+(L-8)+'" y="'+(y+4)+'" text-anchor="end" font-size="11" fill="var(--on-surface-variant)">'+fmt(v)+'</text>'}return g}
function bar(x,y0,w,h,fill){const r=Math.min(4,w/2,h);return '<path d="M'+x+','+y0+' V'+(y0-h+r)+' q0,-'+r+' '+r+',-'+r+' H'+(x+w-r)+' q'+r+',0 '+r+','+r+' V'+y0+' Z" fill="'+fill+'"/>'}
function drawMain(){
 const box=$("#chart"),leg=$("#leg");const W=box.clientWidth||900,H=240,L=52,R=8,T=12,B=28,pw=W-L-R,ph=H-T-B;let g="";const hits=[];
 if(view==="time"){
  leg.innerHTML='';
  const pts=data.recent.filter(e=>e.ts>=Date.now()-range*3600e3&&e.kind!=="birthday_run").reverse();
  if(!pts.length){box.innerHTML='<div class="empty">'+icon("hourglass_empty")+'No interactions in this period yet.</div>';return}
  const max=Math.max(5000,...pts.map(e=>e.totalMs||0))*1.12;const nice=[1000,2000,5000,10000,15000,30000,60000];const step=nice.find(s=>max/s<=5)||60000;
  g+=axis(W,L,R,T,ph,max,step,(v)=>v?secs(v):"0");const slot=pw/pts.length,bw=Math.max(3,Math.min(26,slot-2)),y0=T+ph;
  pts.forEach((e,i)=>{const cx=L+(i+.5)*slot;if(e.state==="sent"||e.state==="running"){const h=Math.max(2,((e.totalMs||0)/max)*ph);g+=bar(cx-bw/2,y0,bw,h,"var(--s1)")}
   else g+='<text x="'+cx+'" y="'+(y0-6)+'" text-anchor="middle" font-size="13" font-weight="700" fill="'+(e.state==="failed"?"var(--critical)":"var(--serious)")+'">'+(e.state==="failed"?"✕":"▲")+'</text>';
   g+='<rect data-i="'+i+'" x="'+(cx-Math.max(bw,12)/2)+'" y="'+T+'" width="'+Math.max(bw,12)+'" height="'+ph+'" fill="transparent"/>'});
  const n=Math.min(6,pts.length);for(let k=0;k<n;k++){const i=Math.round(k*(pts.length-1)/Math.max(1,n-1));g+='<text x="'+(L+(i+.5)*slot)+'" y="'+(H-8)+'" text-anchor="middle" font-size="11" fill="var(--on-surface-variant)">'+new Date(pts[i].ts).toLocaleString([], range>24?{month:"short",day:"numeric"}:{hour:"2-digit",minute:"2-digit"})+'</text>'}
  g+='<line x1="'+L+'" x2="'+(W-R)+'" y1="'+y0+'" y2="'+y0+'" stroke="var(--axis)"/>';
  box.innerHTML='<svg viewBox="0 0 '+W+' '+H+'" height="'+H+'" role="img" aria-label="Response time per interaction">'+g+'</svg>';
  box.querySelector("svg").onmousemove=(ev)=>{const i=ev.target.dataset&&ev.target.dataset.i;if(i==null)return hideTip();const e=pts[i];showTip(ev,'<b>'+new Date(e.ts).toLocaleString()+'</b><br>'+esc(e.kind)+' · '+ST[e.state][1]+'<br>Total '+secs(e.totalMs)+' · AI '+secs(e.llmMs)+' · Telegram '+secs(e.deliveryMs)+(e.model?'<br>'+esc(e.model):''))};
 } else {
  const days=data.daily;const tot=days.map(x=>x.sent+x.failed+x.cutOff);const max=Math.max(4,...tot)*1.15;const st=[1,2,5,10,20,50,100,200,500].find(s=>max/s<=5)||1000;
  g+=axis(W,L,R,T,ph,max,st,(v)=>String(Math.round(v)));const slot=pw/days.length,bw=Math.min(56,slot*.55),y0=T+ph;
  days.forEach((x,i)=>{const cx=L+(i+.5)*slot;let y=y0;const segs=[["sent","var(--s1)"],["failed","var(--critical)"],["cutOff","var(--serious)"]].filter(([k])=>x[k]>0);
   segs.forEach(([k,c],j)=>{const h=Math.max(3,(x[k]/max)*ph);const top=j===segs.length-1;g+=top?bar(cx-bw/2,y,bw,h,c):'<rect x="'+(cx-bw/2)+'" y="'+(y-h+2)+'" width="'+bw+'" height="'+(h-2)+'" fill="'+c+'"/>';y-=h});
   const dt=new Date(x.date+"T00:00:00");g+='<text x="'+cx+'" y="'+(H-8)+'" text-anchor="middle" font-size="11" fill="var(--on-surface-variant)">'+dt.toLocaleDateString([], {weekday:"short",day:"numeric"})+'</text>';
   if(tot[i])g+='<text x="'+cx+'" y="'+(y-6)+'" text-anchor="middle" font-size="11" fill="var(--on-surface)">'+tot[i]+'</text>';
   g+='<rect data-i="'+i+'" x="'+(cx-slot/2)+'" y="'+T+'" width="'+slot+'" height="'+ph+'" fill="transparent"/>'});
  g+='<line x1="'+L+'" x2="'+(W-R)+'" y1="'+y0+'" y2="'+y0+'" stroke="var(--axis)"/>';
  box.innerHTML='<svg viewBox="0 0 '+W+' '+H+'" height="'+H+'" role="img" aria-label="Daily interactions by outcome">'+g+'</svg>';
  leg.innerHTML='<div class="legend"><span><i style="background:var(--s1)"></i>Delivered</span><span><i style="background:var(--critical)"></i>Failed</span><span><i style="background:var(--serious)"></i>Cut off</span></div>';
  box.querySelector("svg").onmousemove=(ev)=>{const i=ev.target.dataset&&ev.target.dataset.i;if(i==null)return hideTip();const x=days[i];showTip(ev,'<b>'+new Date(x.date+"T00:00:00").toLocaleDateString([], {weekday:"long",month:"short",day:"numeric"})+'</b><br>Delivered '+x.sent+' · Failed '+x.failed+' · Cut off '+x.cutOff)};
 }
 box.querySelector("svg").onmouseleave=hideTip;
}
function drawHeat(){
 const box=$("#heat");const W=box.clientWidth||500,L=36,T=4,R=4,cw=(W-L-R)/24,ch=Math.max(16,Math.min(26,cw*1.1)),H=T+ch*7+22;const days=["Mon","Tue","Wed","Thu","Fri","Sat","Sun"];
 const max=Math.max(1,...data.heat.flat());const lvl=(v)=>v===0?0:Math.min(6,1+Math.floor((v/max)*5.999));let g="";
 data.heat.forEach((row,d)=>{g+='<text x="'+(L-6)+'" y="'+(T+d*ch+ch/2+4)+'" text-anchor="end" font-size="11" fill="var(--on-surface-variant)">'+days[d]+'</text>';
  row.forEach((v,h)=>{g+='<rect data-d="'+d+'" data-h="'+h+'" x="'+(L+h*cw+1)+'" y="'+(T+d*ch+1)+'" width="'+(cw-2)+'" height="'+(ch-2)+'" rx="3" fill="var(--h'+lvl(v)+')"/>'})});
 [0,6,12,18,23].forEach(h=>g+='<text x="'+(L+h*cw+cw/2)+'" y="'+(H-6)+'" text-anchor="middle" font-size="11" fill="var(--on-surface-variant)">'+(h===0?"12a":h<12?h+"a":h===12?"12p":(h-12)+"p")+'</text>');
 box.innerHTML='<svg viewBox="0 0 '+W+' '+H+'" height="'+H+'" role="img" aria-label="Interactions by weekday and hour">'+g+'</svg><div class="legend"><span>Fewer</span>'+[0,1,2,3,4,5,6].map(i=>'<i style="background:var(--h'+i+');margin:0"></i>').join(" ")+'<span>More</span><span style="margin-left:auto">Peak: '+max+' in one hour</span></div>';
 const svg=box.querySelector("svg");svg.onmousemove=(ev)=>{const t=ev.target.dataset;if(!t||t.d==null)return hideTip();const v=data.heat[t.d][t.h];showTip(ev,'<b>'+days[t.d]+' '+String(t.h).padStart(2,"0")+':00 IST</b><br>'+v+' interaction'+(v===1?"":"s"))};svg.onmouseleave=hideTip;
}
addEventListener("resize",()=>{if(data){drawMain();drawHeat()}});
load();setInterval(()=>{if(key&&auto&&document.visibilityState==="visible"&&Date.now()-lastLoad>55000)load()},5000);
</script></body></html>`;
