(function(){
"use strict";
const D = window.SSP_DATA;
const DR = window.SSP_DRILL || {items:[], macros:{}};
const KEY = "spt-trainer-v1";
const $ = (s, el=document) => el.querySelector(s);
const app = $("#app");
const topicById = Object.fromEntries(D.topics.map(t => [t.id, t]));
const mcqById = Object.fromEntries(D.mcq.map(x => [x.id, x]));
const tfById = Object.fromEntries(D.tf.map(x => [x.id, x]));
const drillById = Object.fromEntries(DR.items.map(x => [x.id, x]));
const XR = window.SPT_EXER;
const exById = Object.fromEntries(D.ex.map(x => [x.id, x]));
const secById = Object.fromEntries(D.xsecs.map(x => [x.id, x]));
const KINDS = {S:"Say it", D:"Derive it", C:"Check", L:"Connect", E:"Exam"};
const DAY = 86400000;
const INT = [0,1,2,4,8,16,32];           // days between reviews, by box

// ---------- state ----------
function blank(){ return {sel: D.topics.map(t=>t.id), mcq:{}, tf:{}, flash:{}, fdue:{}, bank:{}, wrong:{}, best:{lightning:0},
  exams:[], skipStat:false, drill:{}, order:{}, days:{}, ft:{}, bt:{}, ts:0, epoch:0, num:{}, exb:{}, xopt:{tab:"num"}, dopt:{n:20, kinds:["S","D","C","L","E"], star:false}}; }
let S;
try { S = Object.assign(blank(), JSON.parse(localStorage.getItem(KEY) || "{}")); } catch(e){ S = blank(); }
// topics added later (intro, threads) are selected by default
D.topics.forEach(t=>{ if(!S.seenTopics || !S.seenTopics.includes(t.id)){ if(!S.sel.includes(t.id)) S.sel.push(t.id); } });
S.seenTopics = D.topics.map(t=>t.id);
function store(){ try{ localStorage.setItem(KEY, JSON.stringify(S)); }catch(e){} }
function save(){ S.ts = Date.now(); store(); updateBadge(); schedulePush(); }

// ---------- helpers ----------
const esc = s => String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");
const tx = s => s;                      // the content files already contain HTML
function shuffle(a){ a=a.slice(); for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];} return a; }
const MACROS = Object.assign({}, DR.macros||{});
function math(el){
  if(!window.renderMathInElement){ setTimeout(()=>math(el),120); return; }
  window.renderMathInElement(el,{delimiters:[{left:"$$",right:"$$",display:true},{left:"$",right:"$",display:false}],throwOnError:false,macros:Object.assign({},MACROS)});
}
function katexBlock(el, tex){
  if(!window.katex){ setTimeout(()=>katexBlock(el,tex),120); return; }
  try{ window.katex.render(tex, el, {displayMode:true, throwOnError:false, macros:Object.assign({},MACROS)}); }catch(e){ el.textContent = tex; }
}
const sel = () => S.sel.length ? S.sel : D.topics.map(t=>t.id);
const inSel = x => sel().includes(x.t);
let shownChapter = null;
function render(html){ shownChapter = null; app.innerHTML = html; math(app); window.scrollTo(0,0); }
function updateBadge(){ const n = Object.keys(S.wrong).length; $("#revcount").textContent = n ? n : ""; const d=dueDrill().length; const b=$("#duecount"); if(b) b.textContent = d ? d : ""; }
const today = () => { const d=new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`; };
const endOfToday = () => { const d=new Date(); d.setHours(23,59,59,999); return d.getTime(); };
function tick(){ const k=today(); S.days[k]=(S.days[k]||0)+1; }
function streak(){ let n=0; const d=new Date(); for(;;){ const k=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`; if(S.days[k]) { n++; d.setDate(d.getDate()-1); } else break; } return n; }
const kindTag = k => `<span class="ktag k${k}">${KINDS[k]}</span>`;
const star = s => s ? `<span class="star" title="close to the exam">★</span>` : "";

function topicMastery(tid){
  const xb = D.ex.filter(x=>x.t===tid), ng = XR.gens.filter(x=>x.t===tid);
  const m = D.mcq.filter(x=>x.t===tid), f = D.flash.filter(x=>x.t===tid), t = D.tf.filter(x=>x.t===tid), d = DR.items.filter(x=>x.t===tid);
  const total = m.length + f.length + t.length + d.length + 2*xb.length + 2*ng.length;
  let got = 0;
  m.forEach(x=>{ if(S.mcq[x.id] && S.mcq[x.id].last) got++; });
  t.forEach(x=>{ if(S.tf[x.id] && S.tf[x.id].last) got++; });
  f.forEach(x=>{ if((S.flash[x.id]||0) >= 3) got++; });
  d.forEach(x=>{ if(S.drill[x.id] && S.drill[x.id].b >= 3) got++; });
  xb.forEach(x=>{ if(S.exb[x.id] && S.exb[x.id].r===2) got+=2; }); ng.forEach(x=>{ if(S.num[x.id] && S.num[x.id].run>=2) got+=2; });
  return total ? got/total : 0;
}
function recordMCQ(id, ok){
  const r = S.mcq[id] || {seen:0, right:0, last:false};
  r.seen++; if(ok) r.right++; r.last = ok; r.t = Date.now(); S.mcq[id] = r;
  if(ok) delete S.wrong[id]; else S.wrong[id] = 1;
  tick(); save();
}
function recordTF(id, ok){
  const r = S.tf[id] || {seen:0, right:0, last:false};
  r.seen++; if(ok) r.right++; r.last = ok; r.t = Date.now(); S.tf[id] = r;
  if(ok) delete S.wrong[id]; else S.wrong[id] = 1;
  tick(); save();
}
function prioritise(list, store){
  const a=[], b=[], c=[];
  list.forEach(x=>{ const r=store[x.id]; if(!r) a.push(x); else if(!r.last) b.push(x); else c.push(x); });
  return shuffle(b).concat(shuffle(a), shuffle(c));
}

// ---------- spaced repetition for drill items ----------
function drillPool(){ const o=S.dopt; return DR.items.filter(x=>inSel(x) && o.kinds.includes(x.k) && (!o.star || x.s)); }
function dueDrill(pool){ const e=endOfToday(); return (pool||DR.items).filter(x=>S.drill[x.id] && S.drill[x.id].due<=e); }
function newDrill(pool){ return (pool||DR.items).filter(x=>!S.drill[x.id]); }
function nextBox(b, r){ // r: 0 again, 1 hard, 2 good, 3 easy
  if(r===0) return 0; if(r===1) return Math.max(1,b); if(r===2) return Math.min(6,b+1); return Math.min(6,b+2);
}
function interval(b, r){ if(r===0) return 0; if(r===1) return Math.max(1, Math.round(INT[Math.max(1,b)]/2)); return INT[nextBox(b,r)]; }
function rateDrill(id, r){
  const old = S.drill[id] || {b:0, n:0, lapses:0};
  const b = nextBox(old.b, r);
  const days = interval(old.b, r);
  const d0 = new Date(); d0.setHours(4,0,0,0);
  S.drill[id] = {b, n:old.n+1, lapses:old.lapses+(r===0?1:0), due: r===0 ? Date.now() : d0.getTime()+days*DAY, last:Date.now()};
  tick(); save();
}
const fmtDays = d => d===0 ? "now" : d===1 ? "1 day" : `${d} days`;

// ---------- HOME ----------
function viewHome(){
  const seen = Object.values(S.mcq).reduce((s,r)=>s+r.seen,0) + Object.values(S.tf).reduce((s,r)=>s+r.seen,0);
  const right = Object.values(S.mcq).reduce((s,r)=>s+r.right,0) + Object.values(S.tf).reduce((s,r)=>s+r.right,0);
  const pool = drillPool(), due = dueDrill(pool), nw = newDrill(pool);
  const learned = DR.items.filter(x=>S.drill[x.id] && S.drill[x.id].b>=3).length;
  const st = streak();
  const topics = D.topics.map(t=>{
    const on = S.sel.includes(t.id), m = Math.round(topicMastery(t.id)*100);
    return `<label class="topic ${on?"":"off"}" data-t="${t.id}"><input type="checkbox" ${on?"checked":""}>
      <div class="tn"><div>${esc(t.name)}</div><small>${esc(t.ch)} · ${m}% mastered</small><div class="bar"><i style="width:${m}%"></i></div></div></label>`;
  }).join("");
  render(`
  <h1>Pass Semiconductor Photonics, one small step at a time.</h1>
  <p class="lead">Written exam: 1 h 30, 2 exercises, each with a theory part and a numerical part. So train both: <b>Exercises</b> for the numbers, <b>Drill</b> and <b>Build</b> for the derivations. Quiz, Cards and Lightning are warm-ups.</p>
  <div class="card today">
    <div class="row" style="justify-content:space-between;align-items:flex-start">
      <div><h2 style="margin:0">Today</h2>
        <p class="muted" style="margin:4px 0 0">${due.length} drill item${due.length===1?"":"s"} due for review · ${nw.length} new on your topics · streak ${st} day${st===1?"":"s"}</p></div>
      <a class="btn primary" href="#drill" id="today">Start today's session</a>
    </div>
    <p class="note" style="margin:10px 0 0">${SY.token?`☁︎ Synced with GitHub${SY.login?" ("+esc(SY.login)+")":""} · <a href="#sync">settings</a>`:`Progress is only on this device. <a href="#sync">Sync it across your devices →</a>`}</p>
    <p class="note" style="margin:6px 0 0">A session takes the due reviews first, then new items in book order, ${S.dopt.n} in all. Rate yourself honestly: items you miss come back tomorrow, items you know come back after 2, 4, 8, 16, 32 days.</p>
  </div>
  <div class="grid g4 section">
    <div class="card stat"><b>${learned}/${DR.items.length}</b><span>drill items learned (box ≥ 3)</span></div>
    <div class="card stat"><b>${seen?Math.round(100*right/seen):0}%</b><span>quiz + true/false accuracy (${seen} answers)</span></div>
    <div class="card stat"><b>${XR.gens.filter(x=>S.num[x.id]&&S.num[x.id].run>=2).length}/${XR.gens.length}</b><span>types of numerical exercise solved twice in a row</span></div>
    <div class="card stat"><b>${D.exam.filter(x=>x.ex&&S.exb[x.ex]&&S.exb[x.ex].r===2).length}/${D.exam.filter(x=>x.ex).length}</b><span>official problems you can solve alone</span></div>
  </div>
  <div class="section"><h2>Practice modes</h2>
  <div class="grid g3 modes">
    <a class="card mode" href="#exer"><span class="ico">✐</span><h3>Exercises</h3><p>${XR.gens.length} types with numbers that change every time, checked by the app, and the ${D.ex.length} solved exercises of the exercise book.</p></a>
    <a class="card mode" href="#drill"><span class="ico">✦</span><h3>Drill</h3><p>${DR.items.length} prompts: say it, derive it, check, connect, exam plans. Spaced repetition by days.</p></a>
    <a class="card mode" href="#build"><span class="ico">⇅</span><h3>Build</h3><p>${DR.items.filter(x=>x.o).length} derivations and exam plans cut into steps: put them back in order.</p></a>
    <a class="card mode" href="#exam"><span class="ico">✎</span><h3>Exam simulation</h3><p>2 exercises in 1 h 30: a real past paper, a mock, or a random pair.</p></a>
    <a class="card mode" href="#quiz"><span class="ico">◉</span><h3>Quiz</h3><p>${D.mcq.length} multiple-choice questions. Misses come back first.</p></a>
    <a class="card mode" href="#flash"><span class="ico">▢</span><h3>Flashcards</h3><p>${D.flash.length} short cards, scheduled by days.</p></a>
    <a class="card mode" href="#lightning"><span class="ico">ϟ</span><h3>Lightning</h3><p>60 seconds of true/false. Best: ${S.best.lightning||0}.</p></a>
    <a class="card mode" href="#bank"><span class="ico">≣</span><h3>Question bank</h3><p>All the official problems 2021–2026, by date or by subject, with solutions.</p></a>
    <a class="card mode" href="#review"><span class="ico">↺</span><h3>Review mistakes</h3><p>${Object.keys(S.wrong).length} quiz questions to fix.</p></a>
    <a class="card mode" href="#formulas"><span class="ico">∑</span><h3>Formula sheet</h3><p>${D.formulas.length} formulas: by heart (♥) or to rebuild (↺).</p></a>
    <a class="card mode" href="#book"><span class="ico">❧</span><h3>Book</h3><p>The study book v2 and the exercise book: every chapter, equation and figure.${S.bookAt?" Continue at "+esc(S.bookAt.t||"")+".":""}</p></a>
    <a class="card mode" href="#lab"><span class="ico">∿</span><h3>Lab</h3><p>${window.SSP_LAB?SSP_LAB.sims.length:0} interactive simulations: Fermi level, gain, quantum wells, LED efficiency, DFB laser…</p></a>
  </div></div>
  <div class="section"><div class="row" style="justify-content:space-between"><h2 style="margin:0">Topics</h2>
    <div class="row"><span class="note">Practice only the ticked chapters</span><button class="btn sm" id="all">All</button><button class="btn sm" id="none">None</button></div></div>
    <div class="topics" style="margin-top:12px">${topics}</div></div>`);
  app.querySelectorAll(".topic").forEach(el=>el.addEventListener("click",e=>{
    e.preventDefault(); const id=el.dataset.t;
    S.sel = S.sel.includes(id) ? S.sel.filter(x=>x!==id) : S.sel.concat(id); save(); viewHome();
  }));
  $("#all").onclick=()=>{S.sel=D.topics.map(t=>t.id);save();viewHome();};
  $("#none").onclick=()=>{S.sel=[];save();viewHome();};
  $("#today").onclick=e=>{ e.preventDefault(); const s=buildDrillSession(); if(!s.length){ alert("Nothing due and nothing new on your ticked topics."); return; } goDrill(s); };
}

// ---------- DRILL ----------
let DS = null, pendingDrill = null;
function goDrill(items, label){ pendingDrill = {items, label}; if(location.hash==="#drill") viewDrill(); else location.hash="#drill"; }
function buildDrillSession(){
  const pool = drillPool(), n = S.dopt.n;
  const due = dueDrill(pool).sort((a,b)=>S.drill[a.id].due-S.drill[b.id].due);
  const nw = newDrill(pool);
  return due.slice(0,n).concat(nw.slice(0, Math.max(0, n-due.length)));
}
function viewDrill(){
  if(pendingDrill){ const p=pendingDrill; pendingDrill=null; return startDrill(p.items, p.label); }
  const o = S.dopt;
  const pool = drillPool();
  const chapters = [...new Set(DR.items.map(x=>x.ch))];
  render(`<h1>Drill</h1>
    <p class="lead">Read the prompt, answer <b>out loud or on paper</b> before revealing, then compare step by step and rate yourself. Reviews are scheduled by days: missed items return tomorrow, known ones later and later.</p>
    <div class="card">
      <div class="row"><span>Item types:</span><div class="chips" id="kinds">${Object.entries(KINDS).map(([k,l])=>`<button class="chip k${k} ${o.kinds.includes(k)?"on":""}" data-k="${k}">${l}</button>`).join("")}</div></div>
      <div class="row" style="margin-top:12px"><label class="row"><input type="checkbox" id="star" ${o.star?"checked":""}> Starred only (closest to the exam)</label></div>
      <div class="row" style="margin-top:12px"><span>Session size:</span><div class="seg" id="n">${[10,20,40].map(k=>`<button data-n="${k}" class="${o.n===k?"on":""}">${k}</button>`).join("")}</div></div>
      <p class="note" style="margin-top:12px">On your ticked topics: ${pool.length} items · ${dueDrill(pool).length} due · ${newDrill(pool).length} new.</p>
      <div class="actions"><button class="btn primary" id="go" ${pool.length?"":"disabled"}>Start session</button></div>
    </div>
    <div class="card section"><h3>Or go through one chapter in book order</h3>
      <div class="row">${chapters.map(c=>{const it=DR.items.filter(x=>x.ch===c); const done=it.filter(x=>S.drill[x.id]).length; return `<button class="btn sm" data-ch="${c}" title="${esc(it[0].chap)}">Ch. ${c} <span class="muted">${done}/${it.length}</span></button>`;}).join("")}</div>
      <p class="note">Chapter order ignores the filters above and the schedule, but your ratings still count.</p>
    </div>`);
  app.querySelectorAll("#kinds .chip").forEach(b=>b.onclick=()=>{ const k=b.dataset.k; o.kinds = o.kinds.includes(k) ? o.kinds.filter(x=>x!==k) : o.kinds.concat(k); if(!o.kinds.length) o.kinds=[k]; save(); viewDrill(); });
  $("#star").onchange=e=>{ o.star=e.target.checked; save(); viewDrill(); };
  app.querySelectorAll("#n button").forEach(b=>b.onclick=()=>{ o.n=+b.dataset.n; save(); viewDrill(); });
  $("#go").onclick=()=>{ const s=buildDrillSession(); if(!s.length){ alert("Nothing due and nothing new with these filters."); return; } startDrill(s); };
  app.querySelectorAll("button[data-ch]").forEach(b=>b.onclick=()=>startDrill(DR.items.filter(x=>x.ch===b.dataset.ch), "Chapter "+b.dataset.ch));
}
function startDrill(items, label){
  DS = {items: items.slice(), i:0, label: label||"Session", counts:[0,0,0,0], requeued:{}, t0:Date.now()};
  showDrill(false);
}
function showDrill(revealed){
  const x = DS.items[DS.i];
  if(!x) return drillEnd();
  const r = S.drill[x.id];
  const box = r ? r.b : 0;
  const hint = {S:"Say it out loud, in full sentences, as if explaining to a friend. Stop where you hesitate.",
                D:"Write the derivation on paper from the start, without looking. Then check every step.",
                C:"Answer in one or two sentences, with the number or the reason.",
                L:"Say the link in a few sentences: what is the same, what is different.",
                E:"Say or write the plan of the answer: the points, the sketches, the key formulas."}[x.k];
  render(`<div class="qhead"><span>${kindTag(x.k)} ${star(x.s)} <span class="tag">${esc(topicById[x.t]?topicById[x.t].name:x.t)}</span></span><span>${DS.label} · ${DS.i+1} / ${DS.items.length}</span></div>
    <div class="progress"><i style="width:${100*DS.i/DS.items.length}%"></i></div>
    <div class="card drillcard">
      <div class="dsec">${esc(x.id)} · ${x.sec}</div>
      <div class="question">${x.q}</div>
      ${revealed?"":`<p class="note">${hint}</p>
        <details class="scratch"><summary>Write your attempt here (optional)</summary><textarea class="notes" id="att" placeholder="Your answer, or the outline of the derivation…">${esc(DS.att||"")}</textarea></details>`}
      ${revealed?`${DS.att?`<details class="scratch" open><summary>Your attempt</summary><div class="att">${esc(DS.att)}</div></details>`:""}<div class="answer dans">${x.a}</div>${drillExtras(x)}`:""}
      <div class="boxes">${[1,2,3,4,5,6].map(k=>`<span class="${k<=box?"f":""}"></span>`).join("")}</div>
    </div>
    <div class="actions">
      ${revealed?[0,1,2,3].map(k=>`<button class="btn rate r${k}" data-r="${k}">${["✗ Again","Hard","✓ Good","Easy"][k]}<small>${fmtDays(interval(box,k))}</small></button>`).join("")
        :`<button class="btn" id="skipd">Skip</button><button class="btn primary" id="show">Show answer <span class="kbd">(space)</span></button>`}
    </div>
    ${revealed?`<p class="note" style="text-align:center">Again: you could not do it · Hard: with gaps or errors · Good: right, with effort · Easy: right and fluent. <span class="kbd">Keys 1–4.</span></p>`:""}`);
  if(revealed){ app.querySelectorAll(".rate").forEach(b=>b.onclick=()=>rateD(+b.dataset.r)); }
  else{
    $("#show").onclick=()=>{ const a=$("#att"); DS.att = a ? a.value : ""; showDrill(true); };
    $("#skipd").onclick=()=>{ DS.att=""; DS.i++; showDrill(false); };
  }
  DS.revealed = revealed;
}
function rateD(r){
  const x = DS.items[DS.i];
  rateDrill(x.id, r); DS.counts[r]++;
  if(r===0 && !DS.requeued[x.id]){ DS.requeued[x.id]=1; DS.items.push(x); }
  DS.att=""; DS.i++; showDrill(false);
}
function drillEnd(){
  const c = DS.counts, mins = Math.round((Date.now()-DS.t0)/60000);
  const tomorrow = endOfToday()+DAY;
  const dueTomorrow = DR.items.filter(x=>S.drill[x.id] && S.drill[x.id].due<=tomorrow && S.drill[x.id].due>endOfToday()).length;
  render(`<div class="card" style="text-align:center"><h2>${DS.label} done</h2>
    <div class="result-big">${c[2]+c[3]} / ${c.reduce((a,b)=>a+b,0)}</div>
    <p class="muted">${c[3]} easy · ${c[2]} good · ${c[1]} hard · ${c[0]} again · ${mins} min · ${dueTomorrow} due tomorrow</p>
    <div class="row" style="justify-content:center"><button class="btn primary" id="again">Another session</button><a class="btn" href="#build">Build a derivation</a><a class="btn" href="#home">Home</a></div></div>`);
  $("#again").onclick=()=>{ const s=buildDrillSession(); if(s.length) startDrill(s); else viewDrill(); };
}

// ---------- BUILD (put steps in order) ----------
let B = null;
function viewBuild(){
  const pool = DR.items.filter(x=>x.o && inSel(x));
  const played = pool.filter(x=>S.order[x.id]).length;
  render(`<h1>Build</h1>
    <p class="lead">A derivation or an exam plan, cut into its steps and shuffled. Tap the steps in the right order. Before tapping, say to yourself <b>why</b> that step comes next: what it uses and what it gives. A wrong tap counts as a mistake; the hint shows the next step.</p>
    <div class="card"><div class="row"><span>Kind:</span><div class="seg" id="kind"><button data-k="D" class="on">Derivations</button><button data-k="E">Exam plans</button><button data-k="*">Both</button></div></div>
    <p class="note" style="margin-top:12px">${pool.length} on your ticked topics · ${played} already built.</p>
    <div class="actions"><button class="btn primary" id="go" ${pool.length?"":"disabled"}>Start</button></div></div>
    <div class="card section"><h3>Pick one</h3><div class="blist">${pool.map(x=>{const r=S.order[x.id]; return `<button class="bitem" data-id="${x.id}">${kindTag(x.k)} <span class="bq">${x.q.replace(/<\/?p>/g,"")}</span> ${r?`<span class="conf ${r.last===0?"c2":r.last<=2?"c1":"c0"}">${r.last} err</span>`:""}</button>`;}).join("")}</div></div>`);
  let kind="D";
  app.querySelectorAll("#kind button").forEach(b=>b.onclick=()=>{kind=b.dataset.k;app.querySelectorAll("#kind button").forEach(z=>z.classList.toggle("on",z===b));});
  $("#go").onclick=()=>{ const l = pool.filter(x=>kind==="*"||x.k===kind); if(!l.length) return;
    const a=l.filter(x=>!S.order[x.id]), bb=l.filter(x=>S.order[x.id] && S.order[x.id].last>0), c=l.filter(x=>S.order[x.id] && S.order[x.id].last===0);
    const pick = shuffle(bb).concat(shuffle(a), shuffle(c))[0]; startBuild(pick); };
  app.querySelectorAll(".bitem").forEach(b=>b.onclick=()=>startBuild(drillById[b.dataset.id]));
}
function startBuild(x){
  const n = x.o.steps.length;
  let order = shuffle([...Array(n).keys()]);
  if(n>1 && order.every((v,i)=>v===i)) order = order.reverse();
  B = {x, order, placed:[], errors:0, done:false};
  showBuild();
}
function showBuild(flash){
  const x=B.x, n=x.o.steps.length;
  render(`<div class="qhead"><span>${kindTag(x.k)} ${star(x.s)} <span class="tag">${esc(topicById[x.t]?topicById[x.t].name:x.t)}</span></span><span>${B.placed.length} / ${n} steps · ${B.errors} mistake${B.errors===1?"":"s"}</span></div>
    <div class="card">
      <div class="dsec">${esc(x.id)} · ${x.sec}</div>
      <div class="question">${x.q}</div>
      ${x.o.intro?`<div class="intro">${x.o.intro}</div>`:""}
      <h3 class="bh">Your ${x.k==="E"?"plan":"derivation"}</h3>
      <ol class="built">${B.placed.map(i=>`<li>${x.o.steps[i]}</li>`).join("") || `<li class="ph">Tap the first step below</li>`}</ol>
      ${B.done?"":`<h3 class="bh">Pieces</h3><div class="pieces">${B.order.filter(i=>!B.placed.includes(i)).map(i=>`<button class="piece" data-i="${i}">${x.o.steps[i]}</button>`).join("")}</div>`}
      ${B.done?`<div class="explain ${B.errors===0?"good":"bad"}"><b class="v">${B.errors===0?"Perfect order.":B.errors+" mistake"+(B.errors===1?"":"s")+". Build it again tomorrow."}</b>Now read the full answer once more, and say each step's reason out loud.</div>
        <details class="scratch"><summary>Full answer</summary><div class="dans">${x.a}</div>${drillExtras(x)}</details>`:""}
    </div>
    <div class="actions">${B.done?`<button class="btn" id="list">Choose another</button><button class="btn primary" id="next">Next →</button>`:`<button class="btn" id="hint">Hint: next step</button><button class="btn" id="giveup">Show the answer</button>`}</div>`);
  if(flash!==undefined){ const el=app.querySelector(`.piece[data-i="${flash}"]`); if(el){ el.classList.add("shake"); } }
  app.querySelectorAll(".piece").forEach(b=>b.onclick=()=>tapPiece(+b.dataset.i));
  if($("#hint")) $("#hint").onclick=()=>{ B.errors++; tapPiece(B.placed.length, true); };
  if($("#giveup")) $("#giveup").onclick=()=>{ B.errors += n-B.placed.length; B.placed=[...Array(n).keys()]; finishBuild(); };
  if($("#next")) $("#next").onclick=()=>viewBuildNext();
  if($("#list")) $("#list").onclick=()=>viewBuild();
}
function tapPiece(i, viaHint){
  if(B.done) return;
  const want = B.placed.length;
  if(i===want){ B.placed.push(i); if(B.placed.length===B.x.o.steps.length) return finishBuild(); showBuild(); const l=app.querySelectorAll(".built li"); const el=l[l.length-1]; if(el){ el.classList.add("flash-in"); el.scrollIntoView({block:"nearest"}); } }
  else { B.errors++; showBuild(i); }
}
function finishBuild(){
  B.done = true;
  const r = S.order[B.x.id] || {plays:0, best:99};
  S.order[B.x.id] = {plays:r.plays+1, best:Math.min(r.best,B.errors), last:B.errors, t:Date.now()};
  tick(); save(); showBuild();
}
function viewBuildNext(){
  const pool = DR.items.filter(x=>x.o && inSel(x) && x.k===B.x.k && x.id!==B.x.id);
  const a=pool.filter(x=>!S.order[x.id]), bb=pool.filter(x=>S.order[x.id] && S.order[x.id].last>0), c=pool.filter(x=>S.order[x.id] && S.order[x.id].last===0);
  const pick = shuffle(bb).concat(shuffle(a), shuffle(c))[0];
  if(pick) startBuild(pick); else viewBuild();
}

// ---------- QUIZ (MCQ) ----------
let Q = null;
function viewQuiz(){
  const pool = D.mcq.filter(inSel);
  render(`<h1>Quiz</h1><p class="lead">Multiple choice on the topics ticked on the Home page (${sel().length} of ${D.topics.length}). Questions you missed or haven't seen come first. Good as a warm-up; the exam asks you to explain, so follow up with Drill. Keys: <b>1–4</b> to answer, <b>Enter</b> for next.</p>
    <div class="card"><div class="row"><span>Questions per round:</span>
    <div class="seg" id="n"><button data-n="10" class="on">10</button><button data-n="20">20</button><button data-n="40">40</button></div>
    <span class="note">${pool.length} available</span></div>
    <div class="actions"><button class="btn primary" id="go" ${pool.length?"":"disabled"}>Start</button></div></div>`);
  let n=10;
  app.querySelectorAll("#n button").forEach(b=>b.onclick=()=>{n=+b.dataset.n;app.querySelectorAll("#n button").forEach(x=>x.classList.toggle("on",x===b));});
  $("#go").onclick=()=>startQuiz(prioritise(pool,S.mcq).slice(0,n));
}
function startQuiz(items, label){
  Q = {items, i:0, score:0, answered:false, wrong:[], label: label||"Quiz"};
  showQ();
}
function showQ(){
  const x = Q.items[Q.i];
  if(!x){ return quizEnd(); }
  const order = shuffle([0,1,2,3]);
  Q.order = order; Q.answered=false;
  render(`<div class="card">
    <div class="qhead"><span><span class="tag">${esc(topicById[x.t].name)}</span></span><span>${Q.label} · ${Q.i+1} / ${Q.items.length} · score ${Q.score}</span></div>
    <div class="progress"><i style="width:${100*Q.i/Q.items.length}%"></i></div>
    <div class="question">${tx(x.q)}</div>
    <div class="opts">${order.map((oi,k)=>`<button class="opt" data-o="${oi}"><span class="k">${k+1}</span><span>${tx(x.o[oi])}</span></button>`).join("")}</div>
    <div id="fb"></div>
    <div class="actions"><button class="btn" id="skip">Skip</button><button class="btn primary" id="next" style="display:none">Next →</button></div>
  </div>`);
  app.querySelectorAll(".opt").forEach(b=>b.onclick=()=>answerQ(+b.dataset.o));
  $("#skip").onclick=()=>{Q.i++;showQ();};
  $("#next").onclick=()=>{Q.i++;showQ();};
}
function answerQ(oi){
  if(Q.answered) return; Q.answered=true;
  const x = Q.items[Q.i], ok = oi===0;
  if(ok) Q.score++; else Q.wrong.push(x);
  recordMCQ(x.id, ok);
  app.querySelectorAll(".opt").forEach(b=>{ b.disabled=true; const o=+b.dataset.o; if(o===0) b.classList.add("right"); else if(o===oi) b.classList.add("wrong"); });
  const fb = $("#fb");
  fb.innerHTML = `<div class="explain ${ok?"good":"bad"}"><b class="v">${ok?"Correct.":"Not quite — the right answer is highlighted in green."}</b>${tx(x.e)}</div>`;
  math(fb);
  $("#skip").style.display="none"; $("#next").style.display="";
  $("#next").focus({preventScroll:true});
}
function quizEnd(){
  const n=Q.items.length, pct = n?Math.round(100*Q.score/n):0;
  render(`<div class="card" style="text-align:center"><h2>${Q.label} finished</h2>
    <div class="result-big">${Q.score} / ${n}</div><p class="muted">${pct>=80?"Solid. Keep the streak going.":pct>=50?"Good base — review the misses below.":"Worth another pass on these topics."}</p>
    <div class="row" style="justify-content:center"><a class="btn primary" href="#quiz" id="again">New round</a><a class="btn" href="#review">Review mistakes</a><a class="btn" href="#home">Home</a></div></div>
    ${Q.wrong.length?`<div class="card section"><h3>What you missed</h3>${Q.wrong.map(x=>`<div class="mistake"><div class="q">${tx(x.q)}</div><div class="a">✓ ${tx(x.o[0])}</div><div class="note">${tx(x.e)}</div></div>`).join("")}</div>`:""}`);
  $("#again").onclick=(e)=>{e.preventDefault(); viewQuiz();};
}

// ---------- FLASHCARDS (scheduled by days) ----------
let F = null;
function viewFlash(){
  const pool = D.flash.filter(inSel);
  const e = endOfToday();
  const due = pool.filter(x=>(S.fdue[x.id]||0) <= e);
  const order = shuffle(due).sort((a,b)=>(S.flash[a.id]||0)-(S.flash[b.id]||0));
  F = {items: order.slice(0,15), i:0, got:0};
  if(!pool.length) return render(`<h1>Flashcards</h1><div class="card empty">No topics selected. Tick some on the Home page.</div>`);
  if(!F.items.length){
    const next = Math.min(...pool.map(x=>S.fdue[x.id]||Infinity));
    return render(`<h1>Flashcards</h1><div class="card empty">All cards on your topics are done for today. Next card due ${new Date(next).toLocaleDateString()}.<br><br><button class="btn" id="anyway">Practise anyway</button> <a class="btn primary" href="#drill">Go to Drill</a></div>`), ($("#anyway").onclick=()=>{ F={items:shuffle(pool).slice(0,15),i:0,got:0}; showF(false); });
  }
  showF(false);
}
function showF(revealed){
  const x = F.items[F.i];
  if(!x){
    return render(`<div class="card" style="text-align:center"><h2>Session done</h2><div class="result-big">${F.got} / ${F.items.length}</div>
      <p class="muted">Cards you knew move up a box and come back after 1, 2, 4, 8, 16 days; missed cards come back tomorrow.</p>
      <div class="row" style="justify-content:center"><button class="btn primary" id="again">More cards</button><a class="btn" href="#home">Home</a></div></div>`), ($("#again").onclick=viewFlash);
  }
  const box = S.flash[x.id]||0;
  render(`<div class="qhead"><span class="tag">${esc(topicById[x.t].name)}</span><span>Card ${F.i+1} / ${F.items.length} · box ${box}/5</span></div>
    <div class="progress"><i style="width:${100*F.i/F.items.length}%"></i></div>
    <div class="card flashcard"><div class="question">${tx(x.q)}</div>
      ${revealed?`<div class="answer">${tx(x.a)}</div>`:""}
      <div class="boxes">${[1,2,3,4,5].map(k=>`<span class="${k<=box?"f":""}"></span>`).join("")}</div></div>
    <div class="actions" style="justify-content:center">
      ${revealed?`<button class="btn bad" id="miss">✗ Missed it <span class="kbd">(←)</span></button><button class="btn good" id="hit">✓ Knew it <span class="kbd">(→)</span></button>`
                :`<button class="btn primary" id="show">Show answer <span class="kbd" style="color:#dbe6f2">(space)</span></button>`}
    </div><p class="note" style="text-align:center">Try to say the answer out loud (or write it) before revealing — that's what the exam asks.</p>`);
  if(revealed){ $("#miss").onclick=()=>rateF(false); $("#hit").onclick=()=>rateF(true); }
  else $("#show").onclick=()=>showF(true);
  F.revealed = revealed;
}
function rateF(ok){
  const x=F.items[F.i]; const b=S.flash[x.id]||0;
  const nb = ok ? Math.min(5,b+1) : 0;
  S.flash[x.id] = nb; S.ft[x.id] = Date.now(); if(ok) F.got++;
  const d0=new Date(); d0.setHours(4,0,0,0);
  S.fdue[x.id] = d0.getTime() + (ok ? INT[nb] : 1)*DAY;
  tick(); save();
  F.i++; showF(false);
}

// ---------- LIGHTNING (T/F) ----------
let L = null;
function viewLightning(){
  const pool = D.tf.filter(inSel);
  render(`<h1>Lightning</h1><p class="lead">60 seconds. True or false? Use <b>←</b> for false and <b>→</b> for true. Wrong answers are explained at the end and saved for review.</p>
    <div class="card" style="text-align:center"><p>${pool.length} statements on your selected topics · best score ${S.best.lightning||0}</p>
    <button class="btn primary" id="go" ${pool.length?"":"disabled"}>Start</button></div>`);
  $("#go").onclick=()=>{ L={pool:prioritise(pool,S.tf), i:0, score:0, wrong:[], t:60, done:false}; showL(); L.timer=setInterval(tickL,1000); };
}
function tickL(){ if(!L||L.done) return; L.t--; const el=$("#tm"); if(el) el.textContent=L.t; if(L.t<=0) endL(); }
function showL(){
  if(L.i>=L.pool.length){ L.pool = L.pool.concat(shuffle(L.pool)); }
  const x=L.pool[L.i];
  render(`<div class="card" id="lc"><div class="qhead"><span class="tag">${esc(topicById[x.t].name)}</span><span>score <b>${L.score}</b> · <span class="timer" id="tm">${L.t}</span>s</span></div>
    <div class="lightning-stmt">${tx(x.s)}</div>
    <div class="tfbtns"><button class="btn bad" id="f">False <span class="kbd">←</span></button><button class="btn good" id="t">True <span class="kbd">→</span></button></div></div>`);
  $("#f").onclick=()=>ansL(false); $("#t").onclick=()=>ansL(true);
}
function ansL(v){
  if(!L||L.done) return;
  const x=L.pool[L.i], ok = v===x.v;
  recordTF(x.id, ok);
  if(ok) L.score++; else L.wrong.push(x);
  L.i++; showL();
  const c=$("#lc"); c.classList.add(ok?"flash-good":"flash-bad");
}
function endL(){
  L.done=true; clearInterval(L.timer);
  if(L.score > (S.best.lightning||0)){ S.best.lightning=L.score; save(); }
  render(`<div class="card" style="text-align:center"><h2>Time!</h2><div class="result-big">${L.score}</div><p class="muted">correct answers · ${L.wrong.length} wrong · best ${S.best.lightning}</p>
    <div class="row" style="justify-content:center"><button class="btn primary" id="again">Again</button><a class="btn" href="#home">Home</a></div></div>
    ${L.wrong.length?`<div class="card section"><h3>Corrections</h3>${L.wrong.map(x=>`<div class="mistake"><div class="q">${tx(x.s)}</div><div class="a">It's <b>${x.v?"TRUE":"FALSE"}</b>.</div><div class="note">${tx(x.e)}</div></div>`).join("")}</div>`:""}`);
  $("#again").onclick=viewLightning;
}

// "E_Fc − E_c" -> subscripts
const lab = t => esc(t).replace(/_(rad|int|ext|wp|leak|ov|tr|Fc|Fv|Fi|[A-Za-z])/g,"<sub>$1</sub>");
// ---------- EXERCISES ----------
let X = null;                                   // current numerical exercise
const RL = ["not yet","with help","alone"];
const toolsBtn = `<button class="btn sm" type="button" id="tools">⚒ Tools: constants, F₁/₂</button>`;
function openTools(){
  const body = openPeek("Tools", `<a class="btn sm" href="#b/ch:A">Whole toolkit</a>`);
  const ys=[-4,-3,-2.5,-2,-1.5,-1,-.5,0,.5,1,1.5,2,2.5,3,3.5,4,4.5,5,6,7,8,10];
  body.innerHTML = `<div class="card"><h3>F₁/₂ calculator</h3><p class="note">In the exam you have only the graph. Use this to check your reading, or type a value of n/N to find y.</p>
    <div class="row"><label>y = <input class="tokin nin" id="fy" value="1" inputmode="text" autocomplete="off"></label><span>→ F = <b id="fF"></b></span></div><div class="row" style="margin-top:8px"><label>F = n/N = <input class="tokin nin" id="fr" value="1" autocomplete="off"></label><span>→ y = <b id="fY"></b></span></div></div>
    <figure class="bfig"><img src="figs/ch2_F12.svg" alt="graph of F1/2"></figure>
    <div class="tw"><table class="dt"><tr><th>y</th>${ys.slice(0,11).map(y=>`<td>${y}</td>`).join("")}</tr><tr><th>F</th>${ys.slice(0,11).map(y=>`<td>${XR.F(y).toPrecision(3)}</td>`).join("")}</tr></table><table class="dt"><tr><th>y</th>${ys.slice(11).map(y=>`<td>${y}</td>`).join("")}</tr><tr><th>F</th>${ys.slice(11).map(y=>`<td>${XR.F(y).toPrecision(3)}</td>`).join("")}</tr></table></div>
    <div class="card section"><h3>Numbers</h3><ul><li>$k_BT=25.9$ meV at 300 K; $h\\nu[\\mathrm{eV}]=1240/\\lambda[\\mathrm{nm}]$; $e=1.6\\times10^{-19}$ C; $m_0=9.11\\times10^{-31}$ kg; $\\hbar=1.055\\times10^{-34}$ J s; $h=6.626\\times10^{-34}$ J s</li>
    <li>$N=2.51\\times10^{19}\\left(\\frac{m^*}{m_0}\\frac{T}{300}\\right)^{3/2}$ cm$^{-3}$</li><li>$E_1=\\dfrac{376}{(m^*/m_0)L^2}$ meV, $L$ in nm; $\\dfrac{m_0}{\\pi\\hbar^2}=4.18\\times10^{14}$ cm$^{-2}$eV$^{-1}$; times $k_BT$: $1.08\\times10^{13}$ cm$^{-2}$</li>
    <li>GaAs: $E_g=1.424$ eV, $m_c=0.067$, $m_{hh}=0.45$, $m_{lh}=0.082$, $m_v=0.473$, $\\varepsilon_r=12.9$, $N_c=4.35\\times10^{17}$, $N_v=8.2\\times10^{18}$, $n_i=2.1\\times10^6$ cm$^{-3}$</li></ul></div>`;
  math(body);
  const f=()=>{ const y=XR.parse($("#fy").value); $("#fF").textContent=isFinite(y)&&y<200?XR.F(y).toPrecision(3):"?"; const r=XR.parse($("#fr").value); $("#fY").textContent=r>0&&r<500?XR.Fi(r).toFixed(2):"?"; }; $("#fy").oninput=f; $("#fr").oninput=f; f();
}
document.addEventListener("click", e=>{ if(e.target.closest("#tools")){ e.preventDefault(); openTools(); } });
const selSecs = () => D.xsecs.filter(z=>D.ex.some(x=>x.sec===z.id && inSel(x)));
function numStat(id){ const r=S.num[id]; return r ? (r.run>=2 ? `<span class="conf c2">${r.run} in a row</span>` : r.ok ? `<span class="conf c1">${r.ok}/${r.n}</span>` : `<span class="conf c0">0/${r.n}</span>`) : ""; }
function viewExer(args){
  if(args && args[0]==="n" && XR.byId[args[1]]) return startNum(args[1]);
  if(args && args[0]==="b" && exById[args[1]]) return showExb(args[1]);
  const tab = S.xopt.tab;
  const secs = selSecs();
  const list = tab==="num" ? secs.map(z=>{ const g=XR.gens.filter(x=>x.sec===z.id); return g.length?`<div class="area-h">${z.id} · ${z.title}</div><div class="blist">${g.map(x=>`<a class="bitem" href="#exer/n/${x.id}"><span class="bq">${x.title}</span>${numStat(x.id)}</a>`).join("")}</div>`:""; }).join("")
    : secs.map(z=>`<div class="area-h">${z.id} · ${z.title} <a class="xr" href="#b/xsec:${z.id}">theory and method</a></div><div class="blist">${D.ex.filter(x=>x.sec===z.id).map(x=>`<a class="bitem" href="#exer/b/${x.id}"><span class="ktag x${x.k}">${x.id}</span><span class="bq">${x.title}</span>${S.exb[x.id]?`<span class="conf c${S.exb[x.id].r}">${RL[S.exb[x.id].r]}</span>`:""}</a>`).join("")}</div>`).join("");
  render(`<h1>Exercises</h1><p class="lead">First learn the method in the exercise book (link “theory and method”), then practise here.</p>
    <div class="row" style="margin-bottom:14px"><div class="seg" id="tab"><button data-k="num" class="${tab==="num"?"on":""}">Numbers that change</button><button data-k="book" class="${tab==="book"?"on":""}">Exercise book (${D.ex.length})</button></div>${toolsBtn}</div>
    ${tab==="num"?`<div class="card"><p style="margin-top:0">Each exercise has new numbers every time. Solve it on paper, type the results: the app checks them (a few per cent of tolerance), and tells you when it recognises a typical mistake. You can write <code>1.5e17</code> or <code>1.5x10^17</code>.</p><div class="actions" style="justify-content:flex-start"><button class="btn primary" id="mix">Mixed training</button></div><p class="note" style="margin-bottom:0">It starts from the types you have not done, or got wrong, on your ticked topics.</p></div>`
      :`<div class="card"><p style="margin:0">The ${D.ex.length} exercises of the exercise book: <span class="ktag xTHEORY">theory</span> questions, <span class="ktag xEX">official</span> problems, <span class="ktag xNEW">new</span> ones. Try on paper, open the hint only if you are stuck, then compare and say how it went.</p></div>`}
    ${list}`);
  app.querySelectorAll("#tab button").forEach(b=>b.onclick=()=>{ S.xopt={tab:b.dataset.k}; save(); viewExer(); });
  if($("#mix")) $("#mix").onclick=()=>{ const id=nextNum(); if(id){ location.hash="#exer/n/"+id; } };
}
function nextNum(not){ const pool=XR.gens.filter(x=>inSel(x)&&x.id!==not); if(!pool.length) return null; const w=x=>{ const r=S.num[x.id]; return !r?0:r.run===0?0.5:r.run+1; };
  const m=Math.min(...pool.map(w)); return shuffle(pool.filter(x=>w(x)<=m+0.6))[0].id; }
function startNum(id){ const g=XR.byId[id]; X={g, e:g.gen(), tries:0, hint:false, done:false, st:[]}; showNum(); }
function showNum(){
  const {g,e}=X, z=secById[g.sec], r=S.num[g.id];
  render(`<div class="qhead"><span><span class="tag">${z.id} · ${z.title}</span></span><span>${r?`${r.ok} right of ${r.n} · ${r.run} in a row`:"first time"}</span></div>
    <div class="card"><div class="dsec">${g.title}</div><div class="question">${e.text}</div>
      ${e.ask.map((a,i)=>`<div class="ansrow" data-i="${i}"><label for="an${i}">${lab(a.label)} =</label><input class="tokin nin" id="an${i}" autocomplete="off" autocapitalize="off" spellcheck="false" inputmode="text"><span class="unit">${a.unit}</span><span class="fb"></span></div>`).join("")}
      <div id="hintbox"></div><div id="solbox"></div></div>
    <div class="actions"><button class="btn" id="hint">Hint</button><button class="btn" id="sol">Solution</button><button class="btn primary" id="chk">Check</button></div>
    <div class="row section">${toolsBtn}<a class="btn sm xr" href="#b/xsec:${z.id}">📖 Theory and method, ${z.id}</a><a class="btn sm" href="#exer">All exercises</a></div>`);
  $("#hint").onclick=()=>{ X.hint=true; const b=$("#hintbox"); b.innerHTML=`<div class="explain"><b class="v">Hint</b>${e.hint}</div>`; math(b); };
  $("#sol").onclick=()=>endNum(false);
  $("#chk").onclick=checkNum;
  app.querySelectorAll(".nin").forEach((el,i,all)=>el.addEventListener("keydown",ev=>{ if(ev.key==="Enter"){ ev.preventDefault(); if(all[i+1] && !all[i+1].value) all[i+1].focus(); else checkNum(); } }));
  const f=$("#an0"); if(f && matchMedia("(hover:hover)").matches) f.focus({preventScroll:true});
}
function checkNum(){
  if(X.done) return; let all=true, some=false;
  X.e.ask.forEach((a,i)=>{ const row=app.querySelector(`.ansrow[data-i="${i}"]`), inp=row.querySelector("input"), fb=row.querySelector(".fb"); row.classList.remove("ok","no");
    if(!inp.value.trim()){ all=false; fb.textContent=""; return; } some=true; const c=XR.check(a,inp.value);
    if(c===true){ row.classList.add("ok"); fb.textContent="✓"; } else { all=false; row.classList.add("no"); fb.textContent = c===null ? "I can't read this number" : "✗ "+(c.why||""); if(c!==null) X.wrong=true; } });
  if(some && !all) X.tries++;
  if(all) endNum(true);
}
function endNum(ok){
  if(X.done) return; X.done=true; const clean = ok && !X.wrong && !X.hint;
  const r=S.num[X.g.id]||{n:0,ok:0,run:0}; r.n++; if(ok) r.ok++; r.run = clean ? r.run+1 : 0; r.t=Date.now(); r.plays=r.n; S.num[X.g.id]=r; tick(); save();
  const b=$("#solbox"); b.innerHTML=`<div class="explain ${ok?"good":"bad"}"><b class="v">${ok?(clean?"Correct, at the first try.":"Correct."):"Solution"}</b>${X.e.sol}<p class="note">Results: ${X.e.ask.map(a=>`${lab(a.label)} = $${XR.sci(a.val)}$ ${a.unit}`).join(" · ")}</p></div>`; math(b);
  app.querySelector(".actions").innerHTML=`<button class="btn" id="again">Same type, new numbers</button><button class="btn primary" id="nx">Next type →</button>`;
  $("#again").onclick=()=>startNum(X.g.id); $("#nx").onclick=()=>{ const id=nextNum(X.g.id)||X.g.id; if(location.hash==="#exer/n/"+id) startNum(id); else location.hash="#exer/n/"+id; };
  b.scrollIntoView({block:"nearest",behavior:"smooth"});
}
function rateExb(id,r){ S.exb[id]={r, t:Date.now()}; tick(); save(); }
function exBody(x){ return `<div class="exbody">${x.text}</div>`; }
function showExb(id){
  const x=exById[id], z=secById[x.sec], i=D.ex.indexOf(x), nx=D.ex[i+1], pv=D.ex[i-1];
  render(`<div class="bnav">${pv?`<a class="btn sm" href="#exer/b/${pv.id}">← ${pv.id}</a>`:"<span></span>"}<a class="btn sm" href="#exer">All exercises</a>${nx?`<a class="btn sm" href="#exer/b/${nx.id}">${nx.id} →</a>`:"<span></span>"}</div>
    <div class="qhead"><span><span class="ktag x${x.k}">${{THEORY:"Theory question",EX:"Official problem",NEW:"Your turn"}[x.k]}</span> <span class="tag">${z.id} · ${z.title}</span></span><span>${S.exb[id]?RL[S.exb[id].r]:""}</span></div>
    <div class="card bookbody"><div class="dsec">${x.id} · ${x.title}</div>${exBody(x)}
      <details class="scratch"><summary>Hint: what you need</summary><div class="need">${x.need}</div></details>
      <details class="sol" id="sd"><summary>Solution</summary><div class="dans">${x.sol}</div>${secExtras(["xsec:"+x.sec].concat(z.secs), x.figs)}</details></div>
    <div id="rt"></div><div class="row section">${toolsBtn}</div>`);
  $("#sd").addEventListener("toggle",()=>{ if(!$("#sd").open) return; $("#rt").innerHTML=`<div class="actions">${RL.map((l,k)=>`<button class="btn rate ${["r0","r1","r2"][k]}" data-r="${k}">${["✗ Not yet","With help","✓ Alone"][k]}</button>`).join("")}</div>`;
    app.querySelectorAll("#rt .rate").forEach(b=>b.onclick=()=>{ rateExb(id,+b.dataset.r); if(nx) location.hash="#exer/b/"+nx.id; else location.hash="#exer"; }); });
}

// ---------- EXAM SIMULATION: 2 exercises, 1 h 30 ----------
let E = null;
// a running exam survives a reload or a visit to another page
const EKEY = "spt-exam-v1";
function saveE(){ try{ if(E){ const {timer,...z}=E; localStorage.setItem(EKEY,JSON.stringify(z)); } else localStorage.removeItem(EKEY); }catch(e){} }
function tickE(){ clearInterval(E.timer); if(E.end&&!E.open) E.timer=setInterval(()=>{ const el=$("#etm"); if(el&&E) el.textContent=fmtT(E.end-Date.now()); },1000); }
try{ const z=JSON.parse(localStorage.getItem(EKEY)||"null"); if(z&&z.ex&&z.ex.every(l=>l.every(id=>exById[id]))&&Date.now()-z.t0<864e5) E=z; }catch(e){}
const XP = D.exam.filter(x=>x.ex);
const papers = () => { const m={}; D.exam.forEach(x=>{ (m[x.date]=m[x.date]||[]).push(x); }); return Object.entries(m).filter(([d,l])=>l.every(x=>x.ex)).map(([d,l])=>({d,l})); };
function viewExam(){
  if(E){ showE(); tickE(); return; }
  const last=S.exams.slice(-6).reverse(), ps=papers().reverse();
  render(`<h1>Exam simulation</h1><p class="lead">Two exercises in 1 hour and 30 minutes, with a calculator and the graph of F₁/₂. Work on paper. At the end open the solutions and grade yourself honestly, out of 30.</p>
    <div class="card"><h3>Choose the paper</h3><div class="row"><button class="btn primary" data-p="rand">Random pair (two different subjects)</button><button class="btn" data-p="real">A random past paper</button></div>
      <p style="margin:16px 0 6px"><b>Mock exams</b> <span class="note">one theory question and one numerical exercise in each half; new problems, not in the official collection</span></p><div class="row">${D.mock.map((m,i)=>`<button class="btn sm" data-p="mock${i}">Mock ${i+1}</button>`).join("")}</div>
      <p style="margin:16px 0 6px"><b>Past papers</b> <span class="note">complete, without quantum dots</span></p><div class="row">${ps.map((p,i)=>`<button class="btn sm" data-p="p${i}">${p.d}${p.l.length<2?" · 1 ex.":""}</button>`).join("")}</div>
      <p style="margin:16px 0 0"><label class="row"><input type="checkbox" id="tmr" checked> Timer</label></p></div>
    ${last.length?`<div class="card section"><h3>Recent simulations</h3>${last.map(r=>`<div class="mistake"><b>${r.score}/30</b> <span class="muted">· ${new Date(r.d).toLocaleDateString()} · ${esc(r.name||"")} · ${r.min||"?"} min</span></div>`).join("")}</div>`:""}`);
  app.querySelectorAll("button[data-p]").forEach(b=>b.onclick=()=>{ const p=b.dataset.p; let ex,name;
    if(p==="rand"){ const pool=XP.filter(inSel); const a=shuffle(pool.length>1?pool:XP)[0]; const rest=(pool.length>1?pool:XP).filter(x=>x.t!==a.t); const c=shuffle(rest.length?rest:XP.filter(x=>x.t!==a.t))[0]; ex=[[a.ex],[c.ex]]; name=`SE ${a.n} + SE ${c.n}`; }
    else if(p.startsWith("mock")){ ex=D.mock[+p.slice(4)]; name="Mock "+(+p.slice(4)+1); }
    else { const z=p==="real"?shuffle(ps.filter(x=>x.l.length>1))[0]:ps[+p.slice(1)]; ex=z.l.map(x=>[x.ex]); name="Paper of "+z.d; }
    startExam(ex,name,$("#tmr").checked); });
}
function startExam(ex,name,timer){
  E={ex,name,t0:Date.now(),end:timer?Date.now()+ex.length*45*60000:null,notes:ex.map(()=>""),open:false}; showE();
  saveE(); tickE();
}
function fmtT(ms){ if(ms<=0) return "time's up"; const s=Math.floor(ms/1000),h=Math.floor(s/3600),m=Math.floor(s%3600/60),ss=s%60; return `${h}:${String(m).padStart(2,"0")}:${String(ss).padStart(2,"0")}`; }
function showE(){
  const max=E.ex.length===1?30:15;
  render(`<div class="qhead"><span><b>${esc(E.name)}</b></span><span>${E.end&&!E.open?`<span class="timer" id="etm">${fmtT(E.end-Date.now())}</span>`:""}</span></div>
    ${E.ex.map((l,i)=>`<div class="card bookbody" style="margin-bottom:16px"><h2 style="border:none;margin:0 0 8px;padding:0">Exercise ${i+1}</h2>
      ${l.map((id,k)=>`${l.length>1?`<p><b>${k?"Part 2":"Part 1"}</b></p>`:""}${exBody(exById[id])}${E.open?`<details class="sol" open><summary>Solution (${id})</summary><div class="dans">${exById[id].sol}</div>${secExtras(["xsec:"+exById[id].sec],exById[id].figs)}</details>`:""}`).join("")}
      ${E.open?`${E.notes[i]?`<div class="explain"><b class="v">Your notes</b><div style="white-space:pre-wrap">${esc(E.notes[i])}</div></div>`:""}<div class="grade"><label>Your grade for this exercise: <b><span id="gv${i}">0</span>/${max}</b></label><input type="range" min="0" max="${max}" step="0.5" value="0" data-g="${i}"><p class="note">Theory: are all the steps there, with the hypotheses? Numbers: right method counts more than the last digit, but wrong units cost points.</p></div>`:`<textarea class="notes" id="${i?"nt"+i:"nt"}" data-n="${i}" placeholder="Results or notes (optional: work on paper)">${esc(E.notes[i])}</textarea>`}</div>`).join("")}
    <div class="row">${toolsBtn}</div>
    <div class="actions">${E.open?`<button class="btn primary" id="fin">Save the grade</button>`:`<button class="btn" id="quit">Give up</button><button class="btn primary" id="rev">I have finished: show the solutions</button>`}</div>`);
  app.querySelectorAll("textarea[data-n]").forEach(t=>t.oninput=()=>{ E.notes[+t.dataset.n]=t.value; saveE(); });
  if($("#rev")) $("#rev").onclick=()=>{ if(E.end && Date.now()-E.t0<10*60000 && !confirm("Only a few minutes have passed. Show the solutions anyway?")) return; E.min=Math.round((Date.now()-E.t0)/60000); E.open=true; clearInterval(E.timer); saveE(); showE(); };
  if($("#quit")) $("#quit").onclick=()=>{ if(!confirm("Give up this simulation?")) return; clearInterval(E.timer); E=null; saveE(); viewExam(); };
  const g=E.ex.map(()=>0); app.querySelectorAll("input[data-g]").forEach(r=>r.oninput=()=>{ g[+r.dataset.g]=+r.value; $("#gv"+r.dataset.g).textContent=r.value; });
  if($("#fin")) $("#fin").onclick=()=>{ const sc=g.reduce((a,b)=>a+b,0); S.exams.push({d:Date.now(),score:sc,max:30,name:E.name,min:E.min}); E.ex.forEach((l,i)=>l.forEach(id=>{ const f=g[i]/max; S.exb[id]={r:f>=.8?2:f>=.5?1:0,t:Date.now()}; })); tick(); save();
    render(`<div class="card" style="text-align:center"><h2>${esc(E.name)}</h2><div class="result-big">${sc} <span style="font-size:24px" class="muted">/ 30</span></div><p class="muted">${sc>=18?"Passed.":"Not yet: go back to the sections of the exercises where you lost points."} ${E.min} minutes.</p><div class="row" style="justify-content:center"><a class="btn primary" href="#exam" id="again">New simulation</a><a class="btn" href="#exer">Exercises</a></div></div>`);
    E=null; saveE(); $("#again").onclick=e=>{ e.preventDefault(); viewExam(); }; };
}

// ---------- PROBLEM BANK ----------
let bankBy = "date";
function viewBank(){
  const one=x=> x.qd ? `<div class="bitem" style="opacity:.55"><span class="n">SE ${x.n}</span><span class="bq">${x.subj}</span><span class="note">quantum dots: not this year</span></div>` : `<a class="bitem" href="#exer/b/${x.ex}"><span class="n">SE ${x.n}</span><span class="bq">${x.subj}</span><span class="w note">${bankBy==="date"?x.sec:x.date}</span>${S.exb[x.ex]?`<span class="conf c${S.exb[x.ex].r}">${RL[S.exb[x.ex].r]}</span>`:""}</a>`;
  let html="";
  if(bankBy==="date"){ const m={}; D.exam.forEach(x=>(m[x.date]=m[x.date]||[]).push(x)); html=Object.entries(m).reverse().map(([d,l])=>`<div class="area-h">${d}</div><div class="blist">${l.map(one).join("")}</div>`).join(""); }
  else html=D.xsecs.map(z=>{ const l=D.exam.filter(x=>x.sec===z.id); return l.length?`<div class="area-h">${z.id} · ${z.title} (${l.length})</div><div class="blist">${l.map(one).join("")}</div>`:""; }).join("");
  const n=XP.length, k=XP.filter(x=>S.exb[x.ex]&&S.exb[x.ex].r===2).length;
  render(`<h1>Problem bank</h1><p class="lead">The official collection, 2021–2026: ${D.exam.length} problems, ${n} on this year's programme. You can solve ${k} alone.</p><div class="row" style="margin-bottom:6px"><div class="seg" id="by"><button data-k="date" class="${bankBy==="date"?"on":""}">By date</button><button data-k="sec" class="${bankBy==="sec"?"on":""}">By type</button></div></div>${html}`);
  app.querySelectorAll("#by button").forEach(b=>b.onclick=()=>{ bankBy=b.dataset.k; viewBank(); });
}

// ---------- REVIEW ----------
function viewReview(){
  const ids = Object.keys(S.wrong);
  const m = ids.filter(id=>mcqById[id]).map(id=>mcqById[id]);
  const t = ids.filter(id=>tfById[id]).map(id=>tfById[id]);
  const hardD = DR.items.filter(x=>S.drill[x.id] && S.drill[x.id].lapses>=2);
  if(!ids.length && !hardD.length) return render(`<h1>Review</h1><div class="card empty">Nothing to review — no open mistakes. 🎉<br><br><a class="btn primary" href="#quiz">Take a quiz</a></div>`);
  render(`<h1>Review mistakes</h1><p class="lead">Everything you last answered wrong. Retry them: a correct answer removes the question from this list.</p>
    <div class="row">${m.length?`<button class="btn primary" id="rq">Retry ${m.length} quiz question${m.length>1?"s":""}</button>`:""}${t.length?`<button class="btn" id="rt">Retry ${t.length} true/false</button>`:""}${hardD.length?`<button class="btn" id="rd">Drill your ${hardD.length} hardest item${hardD.length>1?"s":""}</button>`:""}</div>
    ${hardD.length?`<p class="note">Hardest drill items: those you rated “Again” at least twice.</p>`:""}
    <div class="card section">${m.map(x=>`<div class="mistake"><span class="tag">${esc(topicById[x.t].name)}</span><div class="q" style="margin-top:6px">${tx(x.q)}</div><div class="a">✓ ${tx(x.o[0])}</div><div class="note">${tx(x.e)}</div></div>`).join("")}
    ${t.map(x=>`<div class="mistake"><span class="tag">${esc(topicById[x.t].name)}</span><div class="q" style="margin-top:6px">${tx(x.s)}</div><div class="a">It's <b>${x.v?"TRUE":"FALSE"}</b>.</div><div class="note">${tx(x.e)}</div></div>`).join("")}
    ${!m.length&&!t.length?`<p class="muted">No open quiz mistakes.</p>`:""}</div>`);
  if($("#rq")) $("#rq").onclick=()=>startQuiz(shuffle(m),"Review");
  if($("#rt")) $("#rt").onclick=()=>startTFReview(shuffle(t));
  if($("#rd")) $("#rd").onclick=()=>goDrill(shuffle(hardD),"Hardest items");
}
let R=null;
function startTFReview(items){ R={items,i:0,score:0}; showR(); }
function showR(){
  const x=R.items[R.i];
  if(!x){ return render(`<div class="card" style="text-align:center"><h2>Done</h2><div class="result-big">${R.score} / ${R.items.length}</div><a class="btn primary" href="#review" id="b">Back to review</a></div>`), ($("#b").onclick=e=>{e.preventDefault();viewReview();}); }
  render(`<div class="card"><div class="qhead"><span class="tag">${esc(topicById[x.t].name)}</span><span>${R.i+1} / ${R.items.length}</span></div>
    <div class="lightning-stmt">${tx(x.s)}</div><div class="tfbtns"><button class="btn bad" id="f">False</button><button class="btn good" id="t">True</button></div><div id="fb"></div>
    <div class="actions"><button class="btn primary" id="nx" style="display:none">Next →</button></div></div>`);
  const go=v=>{ const ok=v===x.v; recordTF(x.id,ok); if(ok)R.score++; $("#f").disabled=$("#t").disabled=true;
    const fb=$("#fb"); fb.innerHTML=`<div class="explain ${ok?"good":"bad"}"><b class="v">${ok?"Correct.":"Wrong — it's "+(x.v?"TRUE":"FALSE")+"."}</b>${tx(x.e)}</div>`; math(fb); $("#nx").style.display=""; $("#nx").focus({preventScroll:true}); };
  $("#f").onclick=()=>go(false); $("#t").onclick=()=>go(true); $("#nx").onclick=()=>{R.i++;showR();};
}

// ---------- FORMULAS ----------
function viewFormulas(){
  let only=false, hidden=false;
  const draw=()=>{
    render(`<h1>Formula sheet</h1><p class="lead"><span class="hk">♥</span> learn it by heart. ↺ do not learn it: rebuild it in a minute, as the note says. Hide the formulas and try to write each one before tapping it.</p>
    <div class="row" style="margin-bottom:10px"><button class="btn sm" id="hide">${hidden?"Show formulas":"Hide formulas"}</button><button class="btn sm" id="only">${only?"Show all":"Only ♥"}</button><a class="btn sm xr" href="#b/sec:A.const">Constants and materials</a></div>
    ${D.xsecs.map(z=>{ const fs=D.formulas.filter(f=>f.sec===z.id && (!only||f.k==="K")); if(!fs.length) return "";
      return `<div class="area-h">${z.id} · ${z.title}</div><div class="card" style="padding:6px 20px">${fs.map(f=>`<div class="formula f2"><div class="fk ${f.k==="K"?"hk":""}">${f.k==="K"?"♥":"↺"}</div><div class="f">${f.f}</div><div class="l">${f.n}</div></div>`).join("")}</div>`; }).join("")}`);
    app.querySelectorAll(".f2 .f").forEach(el=>{ el.style.filter=hidden?"blur(7px)":""; el.style.cursor=hidden?"pointer":""; el.onclick=hidden?()=>{el.style.filter="";}:null; });
    $("#hide").onclick=()=>{ hidden=!hidden; draw(); }; $("#only").onclick=()=>{ only=!only; draw(); };
  };
  draw();
}

// ---------- BOOK, LAB and the side panel ----------
const SECMAP = DR.secmap || {};
const LABNUM = Object.fromEntries(Object.entries(SECMAP).map(([n,l])=>[l,n]));
function linkSecs(html){
  return html.replace(/§\s?([0-9A-Z]+)\.(\d+)(?:[–-](?:([0-9A-Z]+)\.)?(\d+))?/g, (m,c,a,c2,b)=>{
    const one=(n,t)=> SECMAP[n] ? `<a class="xr" href="#b/${SECMAP[n]}">${t}</a>` : t;
    let out = one(c+"."+a, "§"+c+"."+a);
    if(b) out += "–" + one((c2||c)+"."+b, (c2?c2+".":c+".")+b);
    return out; });
}
function secLabelsOf(where){ const out=[]; String(where).replace(/§\s?([0-9A-Z]+)\.(\d+)(?:[–-](?:([0-9A-Z]+)\.)?(\d+))?/g,(m,c,a,c2,b)=>{
    const lo=+a, hi=b&&!c2?+b:lo; for(let k=lo;k<=hi;k++){ const l=SECMAP[c+"."+k]; if(l&&!out.includes(l)) out.push(l); }
    if(c2&&b){ const l=SECMAP[c2+"."+b]; if(l&&!out.includes(l)) out.push(l); } return m; }); return out; }
function figHTML(l){ const f=(DR.figs||{})[l]; if(!f) return ""; return `<figure class="bfig">${f.files.map(z=>`<img loading="lazy" src="figs/${z}" alt="Figure ${f.n}">`).join("")}<figcaption><b>Figure ${f.n}.</b> ${f.cap}</figcaption></figure>`; }
function secExtras(secs, figs){
  let h = "";
  if(figs && figs.length) h += `<div class="dfigs">${figs.map(figHTML).join("")}</div>`;
  const sims = window.SSP_LAB ? SSP_LAB.forSections(secs) : [];
  const links = (secs||[]).filter(l=>LABNUM[l]).map(l=>`<a class="xr chip" href="#b/${l}">📖 §${LABNUM[l]} in the book</a>`);
  const sb = sims.map(sm=>`<button class="chip simchip" type="button" data-sim="${sm.id}">▶ Simulation: ${esc(sm.title)}</button>`);
  if(links.length || sb.length) h += `<div class="extras">${links.join("")}${sb.join("")}</div>`;
  return h;
}
function drillExtras(x){ return secExtras(x.secs, x.figs); }

let bookLoading = null;
function needBook(){
  if(window.SSP_BOOK) return Promise.resolve(window.SSP_BOOK);
  if(!bookLoading) bookLoading = new Promise((res, rej)=>{ const sc=document.createElement("script"); sc.src="book.js";
    sc.onload=()=>res(window.SSP_BOOK); sc.onerror=()=>{ bookLoading=null; rej(new Error("book.js not found")); }; document.head.appendChild(sc); });
  return bookLoading;
}
const chName = ch => ch.n || "";
function viewBook(args){
  if(args && args[0]) return openChapter(args[0], args[1] ? decodeURIComponent(args[1]) : null);
  render(`<h1>Book</h1><p class="lead">The whole study book v2 (chapters and appendices) and the exercise book (Exercises A–H), with every equation and figure. Links to equations, figures and sections work: tap one to jump there. In Drill and Build the same links open the book in a side panel, so you don't lose your place.</p><div id="btoc"><div class="card empty">Loading the book…</div></div>`);
  needBook().then(B=>{ const el=$("#btoc"); if(!el) return;
    el.innerHTML = (S.bookAt?`<div class="card today"><div class="row" style="justify-content:space-between"><span>Continue reading: <b>${esc(S.bookAt.t||"")}</b></span><a class="btn primary" href="#book/${encodeURIComponent(S.bookAt.ch)}${S.bookAt.id?"/"+encodeURIComponent(S.bookAt.id):""}">Continue</a></div></div>`:"") +
      `<div class="btoc">${B.chapters.map(ch=>`<div class="card bch"><a class="bct" href="#book/${encodeURIComponent(ch.id)}"><span class="muted">${chName(ch)||"Introduction"}</span><b>${esc(ch.title)}</b></a>
        ${ch.secs.length?`<ol class="bsecs">${ch.secs.map(([n,t,id])=>`<li><a href="#book/${encodeURIComponent(ch.id)}/${encodeURIComponent(id)}"><span class="sn">${n||"·"}</span> ${t}</a></li>`).join("")}</ol>`:""}</div>`).join("")}</div>`;
    math(el);
  }).catch(()=>{ const el=$("#btoc"); if(el) el.innerHTML=`<div class="card empty">The file <code>book.js</code> is missing next to index.html.</div>`; });
}
function viewBookRef(args){
  const label = args.join("/");
  needBook().then(B=>{ const cid=B.where[label]; if(!cid){ location.hash="#book"; return; } openChapter(cid, "b-"+label, true); });
}
function openChapter(cid, anchor, flash){
  needBook().then(B=>{
    const i = B.chapters.findIndex(c=>c.id===cid); if(i<0){ location.hash="#book"; return; }
    const ch = B.chapters[i], prev = B.chapters[i-1], next = B.chapters[i+1];
    if(shownChapter !== cid){
      const nav = `<div class="bnav">${prev?`<a class="btn sm" href="#book/${encodeURIComponent(prev.id)}">← ${chName(prev)||"Introduction"}</a>`:"<span></span>"}<a class="btn sm" href="#book">Contents</a>${next?`<a class="btn sm" href="#book/${encodeURIComponent(next.id)}">${chName(next)} →</a>`:"<span></span>"}</div>`;
      render(`<div class="bookch">${nav}<div class="bchn">${chName(ch)}</div><h1 class="bh1">${esc(ch.title)}</h1>
        ${ch.secs.length?`<details class="btoc2"><summary>Sections of this chapter</summary><ol class="bsecs">${ch.secs.map(([n,t,id])=>`<li><a href="#book/${encodeURIComponent(ch.id)}/${encodeURIComponent(id)}"><span class="sn">${n||"·"}</span> ${t}</a></li>`).join("")}</ol></details>`:""}
        <div class="bookbody">${ch.html}</div>${nav}</div>`);
      shownChapter = cid;
      // simulation chips under the first matching section heading
      if(window.SSP_LAB) SSP_LAB.sims.forEach(sm=>{ for(const l of sm.secs){ const hd=document.getElementById("b-"+l); if(hd && hd.tagName==="H2"){ const d=document.createElement("div"); d.className="extras"; d.innerHTML=`<button class="chip simchip" type="button" data-sim="${sm.id}">▶ Simulation: ${esc(sm.title)}</button>`; hd.after(d); break; } } });
    }
    S.bookAt = {ch: cid, t: (chName(ch) ? chName(ch)+": " : "") + ch.title, id: anchor && anchor.startsWith("b-s") ? anchor : null}; store();
    if(anchor){ const el = document.getElementById(anchor); if(el){ requestAnimationFrame(()=>{ el.scrollIntoView({block:"start"}); if(flash){ const t = el.classList.contains("anc") ? (el.nextElementSibling||el.parentElement) : el; t.classList.remove("hl"); void t.offsetWidth; t.classList.add("hl"); } }); } }
  }).catch(()=>render(`<div class="card empty">The file <code>book.js</code> is missing next to index.html.</div>`));
}
// side panel ---------------------------------------------------------------
function peekOpen(){ const p=$("#peek"); return p && p.classList.contains("open"); }
function closePeek(){ const p=$("#peek"); if(p){ p.classList.remove("open"); p.querySelector(".pk-body").innerHTML=""; document.body.classList.remove("noscroll"); } }
function openPeek(title, extraHead){
  let p = $("#peek");
  if(!p){ p=document.createElement("div"); p.id="peek"; p.innerHTML=`<div class="pk-back"></div><div class="pk-panel"><div class="pk-head"><b class="pk-t"></b><span class="pk-x"></span><button class="btn sm" id="pkclose" type="button">✕ Close</button></div><div class="pk-body"></div></div>`;
    document.body.appendChild(p); p.querySelector(".pk-back").onclick=closePeek; p.querySelector("#pkclose").onclick=closePeek; }
  p.querySelector(".pk-t").textContent = title; p.querySelector(".pk-x").innerHTML = extraHead || "";
  p.classList.add("open"); document.body.classList.add("noscroll");
  const body = p.querySelector(".pk-body"); body.scrollTop = 0; return body;
}
function peekBook(label){
  const body = openPeek("Book", `<a class="btn sm" href="#b/${label}">Open in the Book</a>`);
  body.innerHTML = `<p class="muted">Loading…</p>`;
  needBook().then(B=>{
    const cid = B.where[label]; const ch = B.chapters.find(c=>c.id===cid); if(!ch){ body.innerHTML="<p>Not found.</p>"; return; }
    const tmp = document.createElement("div"); tmp.innerHTML = ch.html;
    const target = tmp.querySelector('[id="b-'+label+'"]');
    let top = target; while(top && top.parentElement !== tmp) top = top.parentElement;
    let start = top; while(start && start.previousElementSibling && start.tagName !== "H2") start = start.previousElementSibling;
    if(!top){ start = tmp.firstElementChild; }
    const frag = document.createElement("div"); let n = start;
    do { frag.appendChild(n.cloneNode(true)); n = n.nextElementSibling; } while(n && n.tagName !== "H2");
    body.innerHTML = `<div class="pk-ch muted">${chName(ch)} · ${esc(ch.title)}</div><div class="bookbody">${frag.innerHTML}</div>`;
    $("#peek .pk-t").textContent = (LABNUM[label] ? "§"+LABNUM[label] : (/^eq:/.test(label) ? "Equation" : /^fig:/.test(label) ? "Figure" : "Book")) + " · " + (chName(ch) || "Book");
    math(body);
    const el = body.querySelector('[id="b-'+label+'"]'); if(el){ requestAnimationFrame(()=>{ el.scrollIntoView({block:"center"}); const t = el.classList.contains("anc") ? (el.nextElementSibling||el.parentElement) : el; t.classList.add("hl"); }); }
  }).catch(()=>{ body.innerHTML = "<p>The file book.js is missing.</p>"; });
}
function peekSim(id){
  const sm = window.SSP_LAB && SSP_LAB.byId[id]; if(!sm) return;
  const body = openPeek("Simulation", `<a class="btn sm" href="#lab/${id}">Open in the Lab</a>`);
  $("#peek .pk-t").textContent = sm.title;
  const box = document.createElement("div"); body.appendChild(box); SSP_LAB.mount(id, box, math);
}
function peekImg(src, cap){ const body = openPeek("Figure"); body.innerHTML = `<figure class="bfig big"><img src="${src}" alt=""><figcaption>${cap||""}</figcaption></figure>`; math(body); }
document.addEventListener("click", e=>{
  const sb = e.target.closest("[data-sim]"); if(sb){ e.preventDefault(); peekSim(sb.dataset.sim); return; }
  const a = e.target.closest("a.xr");
  if(a){ const label = a.getAttribute("href").replace(/^#b\//,"");
    if((cur==="book"||cur==="b") && !a.closest("#peek")) return;   // normal navigation inside the book
    if(a.closest("#peek")){ e.preventDefault(); const inBook=(cur==="book"||cur==="b"); if(inBook){ closePeek(); location.hash="#b/"+label; } else peekBook(label); return; }
    e.preventDefault(); peekBook(label); return; }
  const img = e.target.closest(".bfig img"); if(img && !img.closest(".big")){ const fc = img.parentElement.querySelector("figcaption"); peekImg(img.getAttribute("src"), fc?fc.innerHTML:""); }
});
// Lab ----------------------------------------------------------------------
function viewLab(args){
  if(!window.SSP_LAB){ return render(`<div class="card empty">lab.js is missing.</div>`); }
  const id = args && args[0];
  if(id && SSP_LAB.byId[id]){
    const sm = SSP_LAB.byId[id];
    const items = DR.items.filter(x=>(x.secs||[]).some(l=>sm.secs.includes(l)));
    render(`<div class="bnav"><a class="btn sm" href="#lab">← All simulations</a><span></span></div><h1>${esc(sm.title)}</h1><div id="simbox"></div>
      <div class="extras">${sm.secs.filter(l=>LABNUM[l]).map(l=>`<a class="xr chip" href="#b/${l}">📖 §${LABNUM[l]}</a>`).join("")}</div>
      ${items.length?`<div class="row section"><button class="btn primary" id="drillit">Drill the ${items.length} items on these sections</button></div>`:""}`);
    SSP_LAB.mount(id, $("#simbox"), math);
    if($("#drillit")) $("#drillit").onclick=()=>goDrill(items, sm.title.split(":")[0]);
    return;
  }
  render(`<h1>Lab</h1><p class="lead">Interactive versions of the book's main plots. Move the sliders and look for what each panel says to notice; then say the physics out loud. Each simulation is also linked from the drill answers and from the book sections it belongs to.</p>
    <div class="grid g2">${SSP_LAB.sims.map(sm=>`<a class="card mode" href="#lab/${sm.id}"><span class="ico">∿</span><h3>${esc(sm.title)}</h3><p class="muted">Chapter ${sm.ch} · ${sm.secs.filter(l=>LABNUM[l]).slice(0,4).map(l=>"§"+LABNUM[l]).join(", ")}</p></a>`).join("")}</div>`);
}

// ---------- SYNC (private GitHub gist) ----------
// Progress is merged item by item (newest rating wins), so two devices never overwrite each other's work.
function mergeState(a, b){
  a = Object.assign(blank(), a||{}); b = Object.assign(blank(), b||{});
  if((b.epoch||0) > (a.epoch||0)) return b;          // the other device reset progress after our data
  if((a.epoch||0) > (b.epoch||0)) return a;
  const m = Object.assign(blank(), a);
  const newer = (b.ts||0) > (a.ts||0) ? b : a;
  ["sel","dopt","xopt","seenTopics"].forEach(k=>{ if(newer[k]!==undefined) m[k]=newer[k]; });
  const pick = (x, y, better) => { const o = Object.assign({}, x||{}); for(const id in (y||{})) if(!(id in o) || better(y[id], o[id])) o[id] = y[id]; return o; };
  const byT = (u,v) => ((u&&u.t)||0) > ((v&&v.t)||0) || (((u&&u.t)||0) === ((v&&v.t)||0) && ((u&&(u.seen||u.plays))||0) > ((v&&(v.seen||v.plays))||0));
  m.mcq = pick(a.mcq, b.mcq, byT); m.tf = pick(a.tf, b.tf, byT); m.order = pick(a.order, b.order, byT);
  m.drill = pick(a.drill, b.drill, (u,v)=>(u.last||0) > (v.last||0));
  m.num = pick(a.num, b.num, byT); m.exb = pick(a.exb, b.exb, byT);
  const byClock = (store, ts, ids) => { const o={}; ids.forEach(id=>{ const ta=(a[ts]||{})[id]||0, tb=(b[ts]||{})[id]||0;
      const src = tb>ta ? b : ta>tb ? a : (id in (a[store]||{}) ? a : b); if(id in (src[store]||{})) o[id]=src[store][id]; }); return o; };
  const fid = new Set([...Object.keys(a.flash||{}), ...Object.keys(b.flash||{})]);
  m.flash = byClock("flash","ft",fid); m.fdue = byClock("fdue","ft",fid);
  m.ft = pick(a.ft, b.ft, (u,v)=>u>v);
  m.bank = byClock("bank","bt",new Set([...Object.keys(a.bank||{}), ...Object.keys(b.bank||{})]));
  m.bt = pick(a.bt, b.bt, (u,v)=>u>v);
  const seen = new Set((a.exams||[]).map(e=>e.d)); m.exams = (a.exams||[]).concat((b.exams||[]).filter(e=>!seen.has(e.d))).sort((x,y)=>x.d-y.d);
  m.days = Object.assign({}, a.days); for(const k in (b.days||{})) m.days[k] = Math.max(m.days[k]||0, b.days[k]);
  m.best = {lightning: Math.max((a.best||{}).lightning||0, (b.best||{}).lightning||0)};
  m.wrong = {}; [m.mcq, m.tf].forEach(st=>{ for(const id in st) if(st[id] && st[id].last===false) m.wrong[id]=1; });
  m.ts = Math.max(a.ts||0, b.ts||0);
  return m;
}
const SKEY = "spt-sync-v1", GFILE = "spt-progress.json", GDESC = "Photonics Trainer progress (synced by the app, do not edit)";
let SY = {}; try{ SY = JSON.parse(localStorage.getItem(SKEY) || "{}"); }catch(e){ SY = {}; }
function saveSY(){ try{ localStorage.setItem(SKEY, JSON.stringify(SY)); }catch(e){} }
async function gh(path, opt){
  opt = opt || {};
  const headers = {Authorization: "Bearer " + SY.token, Accept: "application/vnd.github+json"};
  if(opt.body) headers["Content-Type"] = "application/json";
  const r = await fetch("https://api.github.com" + path, Object.assign({cache:"no-store"}, opt, {headers}));
  if(!r.ok){ const e = new Error("GitHub " + r.status); e.status = r.status; try{ e.msg = (await r.json()).message; }catch(_){} throw e; }
  return r.status === 204 ? null : r.json();
}
let syncing = false, syncAgain = false, pushTimer = null;
function setSyncStatus(t, bad){ SY.status = t; SY.bad = !!bad; const el = $("#syncst"); if(el){ el.textContent = t; el.className = bad ? "bad" : ""; } const s2 = $("#syncst2"); if(s2) s2.textContent = t; }
function schedulePush(){ if(!SY.token || !SY.gist) return; clearTimeout(pushTimer); pushTimer = setTimeout(syncNow, 3000); }
const inSession = () => (cur==="drill" && DS && $(".drillcard")) || (cur==="build" && $(".pieces")) || (cur==="quiz" && $(".opt")) || (cur==="flash" && $(".flashcard")) || (cur==="lightning" && L && !L.done) || (cur==="exam" && $("#nt")) || (cur==="exer" && $(".ansrow"));
async function syncNow(){
  if(!SY.token || !SY.gist) return;
  if(syncing){ syncAgain = true; return; }
  syncing = true; clearTimeout(pushTimer); setSyncStatus("Syncing…");
  try{
    const g = await gh("/gists/" + SY.gist);
    const f = g.files && g.files[GFILE];
    let raw = "", remote = {};
    if(f){ raw = f.truncated ? await (await fetch(f.raw_url, {cache:"no-store"})).text() : f.content; try{ remote = JSON.parse(raw) || {}; }catch(e){ remote = {}; } }
    const before = JSON.stringify(S);
    S = mergeState(S, remote); store(); updateBadge();
    const out = JSON.stringify(S);
    if(out !== raw) await gh("/gists/" + SY.gist, {method:"PATCH", body: JSON.stringify({files: {[GFILE]: {content: out}}})});
    SY.last = Date.now(); saveSY();
    setSyncStatus("Synced " + new Date().toLocaleTimeString([], {hour:"2-digit", minute:"2-digit"}));
    if(out !== before && !inSession() && cur!=="sync") route();
  }catch(e){
    if(e.status === 401) setSyncStatus("Sync stopped: the token is not valid any more (expired or deleted). Open Sync to connect again.", true);
    else if(e.status === 404) setSyncStatus("Sync stopped: the progress gist was not found. Open Sync to connect again.", true);
    else setSyncStatus("Offline or GitHub unreachable — progress is saved here and will sync later.", true);
  }
  syncing = false;
  if(syncAgain){ syncAgain = false; syncNow(); }
}
async function connectSync(token){
  SY = {token: token.trim()};
  const me = await gh("/user"); SY.login = me.login;
  let gist = null;
  for(let page=1; page<=5 && !gist; page++){
    const list = await gh("/gists?per_page=100&page=" + page);
    gist = list.find(x => x.description === GDESC && x.files && x.files[GFILE]);
    if(list.length < 100) break;
  }
  if(!gist) gist = await gh("/gists", {method:"POST", body: JSON.stringify({description: GDESC, public: false, files: {[GFILE]: {content: JSON.stringify(S)}}})});
  SY.gist = gist.id; saveSY();
  await syncNow();
}
function startSync(){
  if(!SY.token || !SY.gist) return;
  setSyncStatus("Syncing…"); syncNow();
  document.addEventListener("visibilitychange", ()=>{ if(document.visibilityState==="visible") syncNow(); else if(pushTimer){ syncNow(); } });
  window.addEventListener("online", syncNow);
  setInterval(()=>{ if(document.visibilityState==="visible") syncNow(); }, 120000);
}
function viewSync(){
  const on = !!(SY.token && SY.gist);
  render(`<h1>Sync across devices</h1>
    <p class="lead">Your progress (drill schedule, ratings, flashcards, exam history, streak) is saved in a <b>secret gist</b> on your GitHub account (it doesn't appear on your profile or in search; only someone with its exact link could open it, and it holds only study progress), and every device you connect reads and writes the same file. Each device needs a GitHub token once. Ratings are merged one by one, so studying on the phone and then on the Mac never loses anything.</p>
    ${on?`<div class="card"><h3>Connected</h3><p>Account <b>${esc(SY.login||"")}</b> · <span id="syncst2">${esc(SY.status||"")}</span></p>
        <div class="actions" style="justify-content:flex-start"><button class="btn primary" id="now">Sync now</button><button class="btn" id="off">Disconnect this device</button></div>
        <p class="note">Disconnecting removes the token from this browser only; the progress stays here and in the gist.</p></div>`
      :`<div class="card"><h3>1 · Create a token (once)</h3>
        <ol class="howto">
          <li>Open <a href="https://github.com/settings/tokens/new?scopes=gist&description=Photonics%20Trainer%20sync" target="_blank" rel="noopener">this GitHub page</a> (signed in to GitHub). The name and the <b>gist</b> box are already filled in: leave every other box empty, so the token can touch only your gists, not your repositories.</li>
          <li>Set <b>Expiration</b> to a date after your exam.</li>
          <li>Click <b>Generate token</b> and copy it (it starts with <code>ghp_</code>). Save it in your password manager or iCloud Keychain: you'll paste it once on each device.</li>
        </ol></div>
      <div class="card section"><h3>2 · Paste it here</h3>
        <input type="password" id="tok" class="tokin" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="ghp_…">
        <div class="actions" style="justify-content:flex-start"><button class="btn primary" id="con">Connect</button></div>
        <div id="cmsg"></div>
        <p class="note">The token is kept only in this browser and is sent only to api.github.com.</p></div>`}`);
  if(on){
    $("#now").onclick = ()=>syncNow();
    $("#off").onclick = ()=>{ if(confirm("Disconnect this device from sync?")){ SY = {}; saveSY(); setSyncStatus(""); viewSync(); } };
  } else {
    $("#con").onclick = async ()=>{
      const t = $("#tok").value; const msg = $("#cmsg");
      if(!/^\s*(ghp_|github_pat_|gho_)/.test(t)){ msg.innerHTML = `<div class="explain bad">That does not look like a GitHub token (it should start with <code>ghp_</code>).</div>`; return; }
      $("#con").disabled = true; msg.innerHTML = `<p class="note">Connecting…</p>`;
      try{ await connectSync(t); startSync(); viewSync(); }
      catch(e){ SY = {}; saveSY(); $("#con").disabled = false;
        msg.innerHTML = `<div class="explain bad">${e.status===401?"GitHub refused the token: check you copied all of it.":e.status===403||e.status===404?"The token works but cannot use gists: tick the <b>gist</b> box when you create it.":"Could not reach GitHub. Check the connection and try again."}</div>`; }
    };
  }
}

// ---------- router & keys ----------
const views = {exer:viewExer, book:viewBook, b:viewBookRef, lab:viewLab, sync:viewSync, home:viewHome, drill:viewDrill, build:viewBuild, quiz:viewQuiz, flash:viewFlash, lightning:viewLightning, exam:viewExam, bank:viewBank, review:viewReview, formulas:viewFormulas};
let cur = "home";
function route(){
  const parts = decodeURIComponent((location.hash||"#home").slice(1)).split("/");
  const v = parts[0]; cur = views[v] ? v : "home";
  if(L && !L.done){ L.done=true; clearInterval(L.timer); }
  if(E && cur!=="exam"){ clearInterval(E.timer); }
  closePeek();
  const navv = cur==="b" ? "book" : cur;
  document.querySelectorAll("#nav a").forEach(a=>a.classList.toggle("on", a.dataset.v===navv));
  views[cur](parts.slice(1));
}
window.addEventListener("hashchange", route);
document.addEventListener("keydown", e=>{
  if(peekOpen()){ if(e.key==="Escape") closePeek(); return; }
  if(e.target.tagName==="TEXTAREA"||e.target.tagName==="INPUT") return;
  if(cur==="quiz"||(cur==="review"&&Q&&$(".opt"))){
    if(/^[1-4]$/.test(e.key) && Q && !Q.answered && $(".opt")){ const b=app.querySelectorAll(".opt")[+e.key-1]; if(b) b.click(); }
    else if(e.key==="Enter" && $("#next") && $("#next").style.display!=="none"){ e.preventDefault(); $("#next").click(); }
  }
  if(cur==="drill" && DS && $(".drillcard")){
    if(e.key===" " && $("#show")){ e.preventDefault(); $("#show").click(); }
    else if(/^[1-4]$/.test(e.key) && $(".rate")){ const b=app.querySelector(`.rate[data-r="${+e.key-1}"]`); if(b) b.click(); }
  }
  if(cur==="flash" && F){
    if(e.key===" " && $("#show")){ e.preventDefault(); $("#show").click(); }
    else if(e.key==="ArrowLeft" && $("#miss")) $("#miss").click();
    else if(e.key==="ArrowRight" && $("#hit")) $("#hit").click();
  }
  if(cur==="lightning" && L && !L.done){
    if(e.key==="ArrowLeft") ansL(false); else if(e.key==="ArrowRight") ansL(true);
  }
});
$("#reset").onclick=()=>{ if(confirm(SY.token?"Erase all progress on ALL your synced devices (exercises, scores, drill schedule, flashcards, exam history)?":"Erase all progress (scores, drill schedule, flashcard boxes, exam history)?")){ S=blank(); S.seenTopics=D.topics.map(t=>t.id); S.epoch=Date.now(); save(); route(); } };
store(); updateBadge(); route(); startSync();
})();
