// Health report + dashboard page. Open https://<worker>/dashboard and enter the dashboard key.
// Checks: each Telegram bot (webhook queue, last delivery error), the D1 database, reply timings
// and failures from bot_events, the birthday job, and (on demand) each AI model.
import { EVENTS } from "./events.js";
import { PROVIDERS, ORDER, callProvider } from "./llm.js";

const DAY = 24 * 60 * 60 * 1000;
const CUT_OFF_AFTER = 60 * 1000; // a reply still "running" after this was cut off by Cloudflare

async function tgCall(token, method) {
  try {
    const r = await fetch(`https://api.telegram.org/bot${token}/${method}`, { signal: AbortSignal.timeout(5000) });
    return await r.json();
  } catch (e) {
    return { ok: false, description: String(e) };
  }
}

// Never returns tokens; only public facts about each bot.
async function checkBot(token, main) {
  const [me, hook] = await Promise.all([tgCall(token, "getMe"), tgCall(token, "getWebhookInfo")]);
  if (!me.ok) return { main, ok: false, error: String(me.description || "getMe failed").slice(0, 120) };
  const h = hook.result || {};
  const lastErrorAgoMin = h.last_error_date ? Math.round((Date.now() / 1000 - h.last_error_date) / 60) : null;
  return {
    main,
    ok: true,
    username: me.result.username,
    name: me.result.first_name,
    mode: h.url ? "webhook" : "polling",
    webhookHost: h.url ? new URL(h.url).host : null,
    pending: h.pending_update_count ?? 0,
    lastError: h.last_error_message || null,
    lastErrorAgoMin,
    readsGroups: !!me.result.can_read_all_group_messages,
  };
}

async function checkDB(env) {
  if (!env.DB) return { ok: false, error: "no database bound" };
  const t = Date.now();
  try {
    await env.DB.prepare("SELECT 1").bind().all();
    return { ok: true, ms: Date.now() - t };
  } catch (e) {
    return { ok: false, error: String(e).slice(0, 120) };
  }
}

async function probeAI(env) {
  const messages = [{ role: "user", content: "Reply with just the word: ok" }];
  const jobs = [];
  for (const name of ORDER) {
    const p = PROVIDERS[name];
    for (const model of p.models(env)) {
      jobs.push(
        (async () => {
          if (!p.key(env)) return { provider: name, model, ok: false, error: "no key" };
          const t = Date.now();
          const r = await callProvider(name, env, messages, model);
          return { provider: name, model, ok: !!r.text, ms: Date.now() - t, status: r.status ?? 200, error: r.error ? String(r.error).slice(0, 120) : null };
        })(),
      );
    }
  }
  return Promise.all(jobs);
}

const pct = (arr, q) => {
  if (!arr.length) return null;
  const s = [...arr].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(q * s.length))];
};

export async function healthReport(env, { probe = false } = {}) {
  const now = Date.now();
  const tokens = [env.TELEGRAM_BOT_TOKEN, ...String(env.MONITOR_BOT_TOKENS || "").split(",").map((s) => s.trim())].filter(Boolean);
  const [bots, db, ai] = await Promise.all([
    Promise.all(tokens.map((t, i) => checkBot(t, i === 0))),
    checkDB(env),
    probe ? probeAI(env) : null,
  ]);

  let events = [];
  if (db.ok) {
    try {
      events = await EVENTS.since(env.DB, now - 7 * DAY);
    } catch (e) {
      db.ok = false;
      db.error = "bot_events: " + String(e).slice(0, 100);
    }
  }
  const state = (e) => (e.ok === 1 ? "sent" : e.ok === 0 ? "failed" : now - e.ts > CUT_OFF_AFTER ? "cut_off" : "running");
  const day = events.filter((e) => e.ts >= now - DAY);
  const replies = day.filter((e) => e.kind === "reply" || e.kind === "welcome" || e.kind === "command");
  const sent = replies.filter((e) => state(e) === "sent");
  const failed = replies.filter((e) => state(e) === "failed");
  const cutOff = replies.filter((e) => state(e) === "cut_off");
  const times = sent.map((e) => e.total_ms).filter((x) => x != null);
  const delivery = replies.map((e) => e.delivery_ms).filter((x) => x != null);
  const byModel = {};
  for (const e of sent) if (e.model) byModel[`${e.provider}/${e.model}`] = (byModel[`${e.provider}/${e.model}`] || 0) + 1;
  const birthday = events.find((e) => e.kind === "birthday_run") || null;
  const finished = sent.length + failed.length + cutOff.length;

  const summary = {
    total: replies.length,
    sent: sent.length,
    failed: failed.length,
    cutOff: cutOff.length,
    successRate: finished ? sent.length / finished : null,
    p50: pct(times, 0.5),
    p95: pct(times, 0.95),
    deliveryP95: pct(delivery, 0.95),
    fallbacks: sent.filter((e) => e.failed_attempts).length,
    byModel,
  };

  // Overall status: critical > warning > good, with the reasons.
  const problems = [];
  for (const b of bots) {
    if (!b.ok) problems.push(["critical", `Bot unreachable: ${b.error}`]);
    else if (b.mode === "webhook" && b.pending > 5) problems.push(["serious", `@${b.username}: ${b.pending} updates waiting in Telegram`]);
    else if (b.mode === "webhook" && b.lastError && b.lastErrorAgoMin < 60) problems.push(["serious", `@${b.username}: Telegram delivery error ${b.lastErrorAgoMin} min ago`]);
    else if (b.mode === "polling" && b.pending > 0) problems.push(["warning", `@${b.username}: ${b.pending} updates unread (is the program that polls it running?)`]);
  }
  if (!db.ok) problems.push(["critical", `Database: ${db.error}`]);
  if (summary.cutOff) problems.push(["serious", `${summary.cutOff} repl${summary.cutOff === 1 ? "y was" : "ies were"} cut off before finishing`]);
  if (summary.failed) problems.push(["serious", `${summary.failed} repl${summary.failed === 1 ? "y" : "ies"} failed`]);
  if (summary.p95 != null && summary.p95 > 15000) problems.push(["warning", `Slow replies: 95% take up to ${(summary.p95 / 1000).toFixed(1)} s`]);
  if (ai) for (const a of ai) if (!a.ok) problems.push(["warning", `AI ${a.model}: ${a.error || a.status}`]);
  const rank = { good: 0, warning: 1, serious: 2, critical: 3 };
  const status = problems.reduce((s, [lvl]) => (rank[lvl] > rank[s] ? lvl : s), "good");

  return {
    generatedAt: now,
    status,
    problems: problems.map(([level, text]) => ({ level, text })),
    bots,
    db,
    ai,
    models: ORDER.flatMap((n) => (PROVIDERS[n].key(env) ? PROVIDERS[n].models(env).map((m) => `${n}/${m}`) : [])),
    summary,
    birthday: birthday && { ts: birthday.ts, state: state(birthday), note: birthday.note },
    recent: events.slice(0, 200).map((e) => ({
      ts: e.ts,
      kind: e.kind,
      state: state(e),
      chatType: e.chat_type,
      totalMs: e.total_ms,
      llmMs: e.llm_ms,
      deliveryMs: e.delivery_ms,
      model: e.model,
      fallback: e.failed_attempts ? JSON.parse(e.failed_attempts).map((a) => `${a.model}: ${a.error || a.status}`).join("; ") : null,
      note: e.note,
    })),
  };
}

export const DASHBOARD_HTML = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Bot health</title>
<meta name="robots" content="noindex">
<style>
:root{--page:#f9f9f9;--surface:#fff;--ink:#191919;--ink2:#666;--grid:#e7e7e7;--axis:#c2c2c2;--s1:#257de0;
--good:#0aac23;--warning:#fbb315;--serious:#f18a59;--critical:#dc3c3d;--good-text:#006c10;color-scheme:light dark}
@media (prefers-color-scheme:dark){:root{--page:#0b0b0b;--surface:#191919;--ink:#efefef;--ink2:#9c9c9c;--grid:#303030;--axis:#474747;--s1:#338ced;--good-text:#53c556}}
*{box-sizing:border-box}body{margin:0;background:var(--page);color:var(--ink);font:14px/1.45 system-ui,-apple-system,"Segoe UI",sans-serif}
main{max-width:1100px;margin:0 auto;padding:20px 16px 40px}
header{display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:16px}
h1{font-size:20px;margin:0 auto 0 0}h2{font-size:14px;margin:0 0 10px;color:var(--ink2);font-weight:600;text-transform:uppercase;letter-spacing:.04em}
button,select{font:inherit;padding:6px 12px;border-radius:8px;border:1px solid var(--axis);background:var(--surface);color:var(--ink);cursor:pointer}
button:disabled{opacity:.5;cursor:default}
.card{background:var(--surface);border:1px solid var(--grid);border-radius:12px;padding:16px;margin-bottom:14px}
.tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px;margin-bottom:14px}
.tile{background:var(--surface);border:1px solid var(--grid);border-radius:12px;padding:12px 14px}
.tile .v{font-size:26px;font-weight:650;font-variant-numeric:tabular-nums}.tile .l{color:var(--ink2);font-size:12px}
.badge{display:inline-flex;align-items:center;gap:6px;padding:3px 10px;border-radius:999px;font-weight:600;font-size:13px}
.badge i{font-style:normal}
.good{background:var(--good);color:#fff}.warning{background:var(--warning);color:#0b0b0b}.serious{background:var(--serious);color:#fff}.critical{background:var(--critical);color:#fff}
.grid2{display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:14px}
table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}th,td{text-align:left;padding:6px 8px;border-bottom:1px solid var(--grid);vertical-align:top}
th{color:var(--ink2);font-weight:600;font-size:12px}td.n{text-align:right}th.n{text-align:right}
.muted{color:var(--ink2)}.small{font-size:12px}ul{margin:0;padding-left:0;list-style:none}li{margin:4px 0}
#chart{position:relative}#chart svg{display:block;width:100%;height:220px}
#tip{position:absolute;pointer-events:none;background:var(--surface);border:1px solid var(--axis);border-radius:8px;padding:6px 9px;font-size:12px;box-shadow:0 2px 8px rgba(0,0,0,.15);display:none;white-space:nowrap}
.login{max-width:380px;margin:80px auto}.login input{width:100%;padding:8px 10px;border-radius:8px;border:1px solid var(--axis);background:var(--surface);color:var(--ink);font:inherit;margin:8px 0}
.scroll{max-height:420px;overflow:auto}
</style></head><body><main id="app"></main>
<script>
const $=(s)=>document.querySelector(s);const app=$("#app");
const ICON={good:"✓",warning:"!",serious:"▲",critical:"✕"};const LABEL={good:"Healthy",warning:"Warning",serious:"Needs attention",critical:"Down"};
const esc=(s)=>String(s??"").replace(/[&<>"]/g,(c)=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const secs=(ms)=>ms==null?"–":ms<1000?ms+" ms":(ms/1000).toFixed(ms<10000?1:0)+" s";
const ago=(ts)=>{const m=Math.round((Date.now()-ts)/60000);return m<1?"just now":m<60?m+" min ago":m<1440?Math.round(m/60)+" h ago":Math.round(m/1440)+" d ago"};
const badge=(lvl,text)=>'<span class="badge '+lvl+'"><i aria-hidden="true">'+ICON[lvl]+'</i>'+esc(text||LABEL[lvl])+'</span>';
const STATE={sent:["good","Sent"],failed:["critical","Failed"],cut_off:["serious","Cut off"],running:["warning","Running"]};
let key=localStorage.getItem("botHealthKey")||"";let data=null;let timer=null;let range=24;

function login(msg){app.innerHTML='<div class="card login"><h1>Bot health</h1><p class="muted">Enter your dashboard key.</p><input id="k" type="password" autocomplete="current-password"><button id="go">Open</button><p class="small" style="color:var(--critical)">'+esc(msg||"")+'</p></div>';
$("#go").onclick=()=>{key=$("#k").value.trim();localStorage.setItem("botHealthKey",key);load()};$("#k").onkeydown=(e)=>{if(e.key==="Enter")$("#go").click()}}

async function load(probe){
  if(!key)return login();
  const r=await fetch("/api/health"+(probe?"?probe=1":""),{headers:{authorization:"Bearer "+key}}).catch(()=>null);
  if(!r){app.innerHTML='<div class="card">Can’t reach the bot. Retrying…</div>';return}
  if(r.status===403){localStorage.removeItem("botHealthKey");key="";return login("That key didn’t work.")}
  data=await r.json();render();
}

function render(){
  const d=data,s=d.summary;
  const rate=s.successRate==null?"–":Math.round(s.successRate*100)+"%";
  app.innerHTML='<header><h1>Bot health</h1>'+badge(d.status)+'<span class="muted small">Updated '+new Date(d.generatedAt).toLocaleTimeString()+' · refreshes every minute</span><button id="ref">Refresh</button></header>'+
  (d.problems.length?'<div class="card"><h2>What needs attention</h2><ul>'+d.problems.map(p=>'<li>'+badge(p.level)+' '+esc(p.text)+'</li>').join("")+'</ul></div>':'<div class="card">'+badge("good","All good")+' <span class="muted">No problems found in the last 24 hours.</span></div>')+
  '<div class="tiles">'+
   tile(s.sent+" / "+s.total,"Replies sent, last 24 h")+tile(rate,"Success rate")+tile(secs(s.p50),"Typical reply time (median)")+tile(secs(s.p95),"Slowest 5% take up to")+
   tile(s.cutOff+s.failed,"Failed or cut off")+tile(secs(s.deliveryP95),"Telegram → bot delay (95%)")+'</div>'+
  '<div class="card"><h2>Reply time per message</h2><div style="display:flex;gap:8px;align-items:center;margin-bottom:8px"><label class="small muted" for="rng">Show</label><select id="rng"><option value="24">Last 24 hours</option><option value="168">Last 7 days</option></select><span class="small muted">Bar height = time from Telegram receiving the message to the reply being sent. Failed and cut-off replies are marked ✕ / ▲.</span></div><div id="chart"><div id="tip"></div></div></div>'+
  '<div class="grid2"><div class="card"><h2>Telegram bots</h2>'+d.bots.map(botRow).join("")+'</div>'+
  '<div class="card"><h2>AI models</h2><p class="small muted">Tried in this order: '+esc(d.models.join(" → ")||"none")+'</p>'+
   (Object.keys(s.byModel).length?'<table><tr><th>Answered by (24 h)</th><th class="n">Replies</th></tr>'+Object.entries(s.byModel).map(([m,n])=>'<tr><td>'+esc(m)+'</td><td class="n">'+n+'</td></tr>').join("")+'</table>':'<p class="muted">No replies yet.</p>')+
   '<p class="small muted">'+s.fallbacks+' repl'+(s.fallbacks===1?"y":"ies")+' needed a backup model.</p>'+
   (d.ai?'<table><tr><th>Live test</th><th class="n">Time</th><th>Result</th></tr>'+d.ai.map(a=>'<tr><td>'+esc(a.model)+'</td><td class="n">'+secs(a.ms)+'</td><td>'+(a.ok?badge("good","OK"):badge("critical",a.status===429?"Limit hit":a.error==="timeout"?"Timed out":"Error"))+'</td></tr>').join("")+'</table>':'')+
   '<button id="probe" style="margin-top:8px">Test AI models now</button> <span class="small muted">uses a tiny bit of free quota</span></div>'+
  '<div class="card"><h2>Database & birthday job</h2><p>'+(d.db.ok?badge("good","Database OK")+' <span class="muted">'+secs(d.db.ms)+'</span>':badge("critical","Database error")+' '+esc(d.db.error))+'</p><p>'+
   (d.birthday?badge(STATE[d.birthday.state][0],{sent:"Birthday job ran",failed:"Birthday job failed",cut_off:"Birthday job cut off",running:"Birthday job running"}[d.birthday.state])+' <span class="muted">'+ago(d.birthday.ts)+' · '+esc(d.birthday.note||"")+'</span>':'<span class="muted">Birthday job hasn’t run yet (runs daily at 00:00 IST).</span>')+'</p></div></div>'+
  '<div class="card"><h2>Recent activity (table view)</h2><div class="scroll"><table><tr><th>When</th><th>What</th><th>Result</th><th class="n">Total</th><th class="n">AI</th><th class="n">Telegram delay</th><th>Model / note</th></tr>'+
   d.recent.slice(0,100).map(e=>'<tr><td>'+new Date(e.ts).toLocaleString([], {month:"short",day:"numeric",hour:"2-digit",minute:"2-digit"})+'</td><td>'+esc(e.kind)+(e.chatType?' <span class="muted small">'+esc(e.chatType)+'</span>':'')+'</td><td>'+badge(STATE[e.state][0],STATE[e.state][1])+'</td><td class="n">'+secs(e.totalMs)+'</td><td class="n">'+secs(e.llmMs)+'</td><td class="n">'+secs(e.deliveryMs)+'</td><td class="small">'+esc(e.model||"")+(e.fallback?'<div class="muted">backup used after: '+esc(e.fallback)+'</div>':'')+(e.note?'<div class="muted">'+esc(e.note)+'</div>':'')+'</td></tr>').join("")+
   '</table>'+(d.recent.length?'':'<p class="muted">Nothing yet. Tag the bot in the group to see it here.</p>')+'</div></div>';
  $("#ref").onclick=()=>load();$("#probe").onclick=async(e)=>{e.target.disabled=true;e.target.textContent="Testing…";await load(true)};
  $("#rng").value=String(range);$("#rng").onchange=(e)=>{range=+e.target.value;drawChart()};
  drawChart();
}
const tile=(v,l)=>'<div class="tile"><div class="v">'+esc(v)+'</div><div class="l">'+esc(l)+'</div></div>';
function botRow(b){
  if(!b.ok)return '<p>'+badge("critical","Unreachable")+' '+esc(b.error)+'</p>';
  let st="good",txt="Healthy";
  if(b.mode==="webhook"&&b.pending>5){st="serious";txt=b.pending+" waiting"}
  else if(b.mode==="webhook"&&b.lastError&&b.lastErrorAgoMin<60){st="serious";txt="Delivery error"}
  else if(b.mode==="polling"&&b.pending>0){st="warning";txt=b.pending+" unread"}
  return '<div style="padding:8px 0;border-bottom:1px solid var(--grid)"><div style="display:flex;justify-content:space-between;gap:8px;align-items:center"><strong>@'+esc(b.username)+'</strong>'+badge(st,txt)+'</div><div class="small muted">'+esc(b.name)+' · '+(b.mode==="webhook"?"webhook → "+esc(b.webhookHost):"polling (read by a program on your computer)")+' · '+b.pending+' waiting'+(b.mode==="webhook"?' · reads group: '+(b.readsGroups?"yes":"no"):'')+'</div>'+
   (b.lastError?'<div class="small muted">Last Telegram error ('+b.lastErrorAgoMin+' min ago): '+esc(b.lastError)+'</div>':'')+'</div>';
}
function drawChart(){
  const box=$("#chart");box.querySelectorAll("svg,p").forEach(n=>n.remove());
  const since=Date.now()-range*3600e3;
  const pts=data.recent.filter(e=>e.ts>=since&&e.kind!=="birthday_run").reverse();
  if(!pts.length){box.insertAdjacentHTML("beforeend",'<p class="muted">No replies in this period.</p>');return}
  const W=box.clientWidth||900,H=220,L=48,R=10,T=10,B=26,pw=W-L-R,ph=H-T-B;
  const vals=pts.map(e=>e.totalMs??0);const max=Math.max(5000,...vals)*1.1;
  const nice=[1000,2000,5000,10000,15000,30000,60000,120000];const step=nice.find(s=>max/s<=5)||Math.ceil(max/5/60000)*60000;
  const y=(v)=>T+ph-(v/max)*ph;const bw=Math.max(3,Math.min(28,pw/pts.length-2));const x=(i)=>L+(i+.5)*(pw/pts.length);
  let g="";for(let v=0;v<=max;v+=step){g+='<line x1="'+L+'" x2="'+(W-R)+'" y1="'+y(v)+'" y2="'+y(v)+'" stroke="var(--grid)" stroke-width="1"/><text x="'+(L-6)+'" y="'+(y(v)+4)+'" text-anchor="end" font-size="11" fill="var(--ink2)">'+(v?secs(v):"0")+'</text>'}
  g+='<line x1="'+L+'" x2="'+(W-R)+'" y1="'+y(0)+'" y2="'+y(0)+'" stroke="var(--axis)"/>';
  const ticks=Math.min(6,pts.length);for(let k=0;k<ticks;k++){const i=Math.round(k*(pts.length-1)/Math.max(1,ticks-1));g+='<text x="'+x(i)+'" y="'+(H-8)+'" text-anchor="middle" font-size="11" fill="var(--ink2)">'+new Date(pts[i].ts).toLocaleString([], range>24?{month:"short",day:"numeric"}:{hour:"2-digit",minute:"2-digit"})+'</text>'}
  pts.forEach((e,i)=>{const bad=e.state==="failed"||e.state==="cut_off";const v=e.totalMs??0;const h=Math.max(2,y(0)-y(v));const cx=x(i);
    if(bad){const c=e.state==="failed"?"var(--critical)":"var(--serious)";g+='<text x="'+cx+'" y="'+(y(0)-6)+'" text-anchor="middle" font-size="13" font-weight="700" fill="'+c+'">'+(e.state==="failed"?"✕":"▲")+'</text>'}
    else{const r=Math.min(4,bw/2);g+='<path d="M'+(cx-bw/2)+','+y(0)+' V'+(y(0)-h+r)+' q0,-'+r+' '+r+',-'+r+' H'+(cx+bw/2-r)+' q'+r+',0 '+r+','+r+' V'+y(0)+' Z" fill="var(--s1)"/>'}
    g+='<rect data-i="'+i+'" x="'+(cx-Math.max(bw,10)/2-1)+'" y="'+T+'" width="'+(Math.max(bw,10)+2)+'" height="'+ph+'" fill="transparent"/>'});
  box.insertAdjacentHTML("beforeend",'<svg viewBox="0 0 '+W+' '+H+'" role="img" aria-label="Reply time per message">'+g+'</svg>');
  const tip=$("#tip");box.querySelector("svg").addEventListener("mousemove",(ev)=>{const i=ev.target.dataset?.i;if(i==null){tip.style.display="none";return}const e=pts[i];
    tip.innerHTML='<strong>'+new Date(e.ts).toLocaleString()+'</strong><br>'+esc(e.kind)+' · '+STATE[e.state][1]+'<br>Total '+secs(e.totalMs)+' · AI '+secs(e.llmMs)+'<br>'+esc(e.model||e.note||"");
    tip.style.display="block";const bx=box.getBoundingClientRect();tip.style.left=Math.min(ev.clientX-bx.left+12,bx.width-200)+"px";tip.style.top=(ev.clientY-bx.top-10)+"px"});
  box.querySelector("svg").addEventListener("mouseleave",()=>tip.style.display="none");
}
window.addEventListener("resize",()=>data&&drawChart());
load();timer=setInterval(()=>{if(key&&document.visibilityState==="visible")load()},60000);
</script></body></html>`;
