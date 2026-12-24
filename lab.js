/* Photonics Trainer · Lab: interactive simulations, same symbols as the study book v2 */
(function(){
"use strict";
const C = {blue:"#1f4e80", orange:"#d9822b", green:"#2e8b57", red:"#b03a2e", grey:"#8a8a8a", purple:"#6a4c93",
           teal:"#2a9d8f", ink:"#1d2733", muted:"#6b7480", line:"#e3ddd0", soft:"#dfe8f2", paper:"#fffdf8"};
const PI = Math.PI;

// ---------- small UI helpers ----------
function h(tag, cls, html){ const e=document.createElement(tag); if(cls) e.className=cls; if(html!=null) e.innerHTML=html; return e; }
function slider(box, o, on){
  const w=h("label","sl"); const l=h("span","sl-l",o.label); const inp=document.createElement("input");
  inp.type="range"; inp.min=o.min; inp.max=o.max; inp.step=o.step||((o.max-o.min)/200); inp.value=o.value;
  const v=h("span","sl-v"); w.append(l,inp,v); box.appendChild(w);
  const fmt=o.fmt||(x=>(+x).toFixed(2));
  const upd=()=>{ v.textContent=fmt(+inp.value); on&&on(+inp.value); };
  inp.addEventListener("input",upd); v.textContent=fmt(+inp.value);
  return {get value(){return +inp.value;}, set(x){inp.value=x; upd();}, el:inp};
}
function seg(box, label, opts, value, on){
  const w=h("div","sl"); w.appendChild(h("span","sl-l",label)); const s=h("div","seg");
  opts.forEach(([k,t])=>{ const b=h("button",k===value?"on":"",t); b.type="button"; b.onclick=()=>{ s.querySelectorAll("button").forEach(x=>x.classList.toggle("on",x===b)); on(k); }; s.appendChild(b); });
  w.appendChild(s); box.appendChild(w); return s;
}
function button(box, text, on, cls){ const b=h("button","btn sm"+(cls?" "+cls:""),text); b.type="button"; b.onclick=on; box.appendChild(b); return b; }
function readout(box){ const r=h("div","readout"); box.appendChild(r); return r; }

// canvas with device-pixel-ratio handling and automatic redraw on resize
function canvas(box, aspect, draw){
  const wrap=h("div","cvwrap"); const cv=document.createElement("canvas"); wrap.appendChild(cv); box.appendChild(wrap); const lg=h("div","cvleg"); lg.hidden=true; box.appendChild(lg); cv._legend=lg;
  const ctx=cv.getContext("2d"); const st={cv,ctx,w:0,h:0};
  st.resize=()=>{ const w=Math.max(260, wrap.clientWidth||600); const hh=Math.round(w*(w<520?Math.max(aspect*1.4,.7):aspect)); const r=window.devicePixelRatio||1;
    cv.width=Math.round(w*r); cv.height=Math.round(hh*r); cv.style.width=w+"px"; cv.style.height=hh+"px"; ctx.setTransform(r,0,0,r,0,0); st.w=w; st.h=hh; draw&&draw(); };
  st.redraw=()=>{ ctx.clearRect(0,0,st.w,st.h); draw&&draw(); };
  if(window.ResizeObserver){ const ro=new ResizeObserver(()=>{ if(Math.abs((wrap.clientWidth||0)-st.w)>2) st.resize(); }); ro.observe(wrap); }
  requestAnimationFrame(st.resize);
  return st;
}
// axes inside a rectangle of a canvas
function Ax(ctx, r, xr, yr){
  const a={ctx, r, xr, yr};
  a.X=x=>r.x+(x-xr[0])/(xr[1]-xr[0])*r.w;
  a.Y=y=>r.y+r.h-(y-yr[0])/(yr[1]-yr[0])*r.h;
  a.frame=(xl,yl,o={})=>{
    ctx.save(); ctx.strokeStyle="#b9b2a4"; ctx.lineWidth=1; ctx.fillStyle=C.muted; ctx.font="12px system-ui, sans-serif";
    const x0 = (o.yAxisAt!=null)?a.X(o.yAxisAt):r.x, y0=(o.xAxisAt!=null)?a.Y(o.xAxisAt):r.y+r.h;
    ctx.beginPath(); ctx.moveTo(r.x,y0); ctx.lineTo(r.x+r.w,y0); ctx.moveTo(x0,r.y); ctx.lineTo(x0,r.y+r.h); ctx.stroke();
    (o.xt||[]).forEach(([v,t])=>{ const X=a.X(v); ctx.beginPath(); ctx.moveTo(X,y0); ctx.lineTo(X,y0+4); ctx.stroke(); ctx.textAlign="center"; ctx.fillText(t,X,y0+16); });
    (o.yt||[]).forEach(([v,t])=>{ const Y=a.Y(v); ctx.beginPath(); ctx.moveTo(x0-4,Y); ctx.lineTo(x0,Y); ctx.stroke(); ctx.textAlign="right"; ctx.fillText(t,x0-6,Y+4); });
    ctx.fillStyle=C.ink; ctx.font="13px system-ui, sans-serif";
    ctx.font="12px system-ui, sans-serif"; const mid=o.xAxisAt!=null&&y0<r.y+r.h-12;
    if(xl){ ctx.textAlign="right"; ctx.fillText(xl, r.x+r.w, mid?r.y+r.h+14:r.y+r.h+29); }
    if(yl){ ctx.textAlign=o.yAxisAt!=null?"center":"left"; ctx.fillText(yl, o.yAxisAt!=null?x0:Math.max(2,x0-26), r.y-6); }
    ctx.restore();
  };
  a.path=(xs,ys,col,lw,dash)=>{ ctx.save(); ctx.strokeStyle=col; ctx.lineWidth=lw||2; if(dash) ctx.setLineDash(dash);
    ctx.beginPath(); let pen=false; for(let i=0;i<xs.length;i++){ const y=ys[i]; if(!isFinite(y)||y<yr[0]-5*(yr[1]-yr[0])||y>yr[1]+5*(yr[1]-yr[0])){ pen=false; continue; }
      const X=a.X(xs[i]), Y=a.Y(y); if(!pen){ ctx.moveTo(X,Y); pen=true; } else ctx.lineTo(X,Y); } ctx.stroke(); ctx.restore(); };
  a.fn=(f,col,lw,dash,x0,x1,n)=>{ x0=x0??xr[0]; x1=x1??xr[1]; n=n||300; const xs=[],ys=[]; for(let i=0;i<=n;i++){ const x=x0+(x1-x0)*i/n; xs.push(x); ys.push(f(x)); } a.path(xs,ys,col,lw,dash); };
  a.clip=(fnc)=>{ ctx.save(); ctx.beginPath(); ctx.rect(r.x,r.y,r.w,r.h); ctx.clip(); fnc(); ctx.restore(); };
  a.dot=(x,y,col,rad)=>{ ctx.save(); ctx.fillStyle=col; ctx.beginPath(); ctx.arc(a.X(x),a.Y(y),rad||5,0,2*PI); ctx.fill(); ctx.restore(); };
  a.vline=(x,col,dash)=>{ ctx.save(); ctx.strokeStyle=col; ctx.setLineDash(dash||[4,4]); ctx.beginPath(); ctx.moveTo(a.X(x),r.y); ctx.lineTo(a.X(x),r.y+r.h); ctx.stroke(); ctx.restore(); };
  a.hline=(y,col,dash)=>{ ctx.save(); ctx.strokeStyle=col; ctx.setLineDash(dash||[4,4]); ctx.beginPath(); ctx.moveTo(r.x,a.Y(y)); ctx.lineTo(r.x+r.w,a.Y(y)); ctx.stroke(); ctx.restore(); };
  a.text=(x,y,t,col,align,font)=>{ ctx.save(); ctx.fillStyle=col||C.ink; ctx.font=font||"13px system-ui, sans-serif"; ctx.textAlign=align||"left"; ctx.fillText(t,a.X(x),a.Y(y)); ctx.restore(); };
  return a;
}
function arrow(ctx,x0,y0,x1,y1,col,lw){ ctx.save(); ctx.strokeStyle=col; ctx.fillStyle=col; ctx.lineWidth=lw||2; ctx.beginPath(); ctx.moveTo(x0,y0); ctx.lineTo(x1,y1); ctx.stroke();
  const ang=Math.atan2(y1-y0,x1-x0), s=9; ctx.beginPath(); ctx.moveTo(x1,y1); ctx.lineTo(x1-s*Math.cos(ang-0.35),y1-s*Math.sin(ang-0.35)); ctx.lineTo(x1-s*Math.cos(ang+0.35),y1-s*Math.sin(ang+0.35)); ctx.closePath(); ctx.fill(); ctx.restore(); }
// the legend is HTML under the drawing, so it never covers a curve
function legend(ctx,items){ const el=ctx.canvas._legend; const t=items.map(([c,t,d])=>`<span><i style="border-top:3px ${d?"dashed":"solid"} ${c}"></i>${t}</span>`).join(""); if(el._t!==t){ el._t=t; el.innerHTML=t; el.hidden=false; } }
function animator(st, step){ // runs step(dt) while the canvas is in the page
  let last=null, on=true, raf=0;
  const loop=t=>{ if(!st.cv.isConnected){ on=false; return; } if(last==null) last=t; const dt=Math.min(0.05,(t-last)/1000); last=t; if(on) step(dt); raf=requestAnimationFrame(loop); };
  raf=requestAnimationFrame(loop);
  return {pause(){on=false;}, play(){on=true; last=null;}, get on(){return on;}, stop(){ cancelAnimationFrame(raf); }};
}
// symmetric real matrix eigenvalues (Jacobi)
function eigSym(A){ const n=A.length; const a=A.map(r=>r.slice());
  for(let sweep=0;sweep<60;sweep++){ let off=0; for(let p=0;p<n;p++) for(let q=p+1;q<n;q++) off+=a[p][q]*a[p][q]; if(off<1e-18) break;
    for(let p=0;p<n;p++) for(let q=p+1;q<n;q++){ if(Math.abs(a[p][q])<1e-15) continue; const th=(a[q][q]-a[p][p])/(2*a[p][q]); const t=Math.sign(th||1)/(Math.abs(th)+Math.sqrt(th*th+1)); const c=1/Math.sqrt(t*t+1), s=t*c;
      for(let k=0;k<n;k++){ const akp=a[k][p], akq=a[k][q]; a[k][p]=c*akp-s*akq; a[k][q]=s*akp+c*akq; }
      for(let k=0;k<n;k++){ const apk=a[p][k], aqk=a[q][k]; a[p][k]=c*apk-s*aqk; a[q][k]=s*apk+c*aqk; } } }
  return a.map((r,i)=>r[i]).sort((x,y)=>x-y); }
const fmt=(x,d=2)=>(Math.abs(x)<1e-9?0:x).toFixed(d);

// =====================================================================
const SIMS = [];

// ---------------- physics ----------------
const Q=1.602176634e-19, HB=1.054571817e-34, M0=9.1093837e-31, KB=1.380649e-23, CL=2.99792458e8;
const kTe=T=>KB*T/Q, NN=(m,T)=>2*Math.pow(m*M0*KB*T/(2*PI*HB*HB),1.5)*1e-6;
const Fh=y=>{ if(y<-12) return Math.exp(y); const v=y**4+50+33.6*y*(1-0.68*Math.exp(-0.17*(y+1)**2)); return 1/(Math.exp(-y)+0.75*Math.sqrt(PI)*Math.pow(v,-0.375)); };
function bis(f,a,b,n=70){ let fa=f(a); for(let i=0;i<n;i++){ const m=(a+b)/2,v=f(m); if((v>0)===(fa>0)){a=m;fa=v;} else b=m; } return (a+b)/2; }
const FhInv=v=>bis(y=>Fh(y)-v,-40,60);
const E1w=(m,L)=>376.03/(m*L*L);          // meV, L in nm
const sup=n=>String(n).split("").map(ch=>({"-":"⁻","0":"⁰","1":"¹","2":"²","3":"³","4":"⁴","5":"⁵","6":"⁶","7":"⁷","8":"⁸","9":"⁹"})[ch]).join("");
const sc=(x,d=1)=>{ if(!x) return "0"; const e=Math.floor(Math.log10(Math.abs(x))); return (x/10**e).toFixed(d)+"·10"+sup(e); };
const kTmeV=25.85;
function fillUnder(ctx,A,f,x0,x1,col,base=0){ ctx.save(); ctx.fillStyle=col; ctx.beginPath(); ctx.moveTo(A.X(x0),A.Y(base)); for(let i=0;i<=200;i++){ const x=x0+(x1-x0)*i/200; ctx.lineTo(A.X(x),A.Y(f(x))); } ctx.lineTo(A.X(x1),A.Y(base)); ctx.closePath(); ctx.fill(); ctx.restore(); }

// 1 · band, velocity, mass --------------------------------------------------------------------
SIMS.push({id:"band", ch:"1", title:"From E(k) to velocity and effective mass", secs:["sec:1.packet","sec:1.mass","sec:1.holes","xsec:A1"],
  intro:`The band $E=-2\\gamma\\cos ka+2\\gamma'\\cos2ka$ of a linear crystal. Move the electron along the band and read slope (velocity) and curvature (mass).`,
  notice:[`Velocity is zero at the bottom and at the top, maximum at the inflection point.`,`At the inflection point the mass diverges: a force changes $k$ but not the velocity.`,`Beyond it the mass is negative: near the top we speak of holes.`,`With $\\gamma'>0$ the bottom becomes flatter (heavier electrons) and the top sharper (lighter holes).`],
  mount(box){ let ka=0.4,g=0.5,g2=0; const a=0.4; const ctl=h("div","ctl"); const st=canvas(box,0.46,draw); box.appendChild(ctl);
    slider(ctl,{label:"k·a / π",min:-1,max:1,step:0.01,value:ka/PI},v=>{ka=v*PI;st.redraw();}); slider(ctl,{label:"γ (eV)",min:0.1,max:1,step:0.05,value:g},v=>{g=v;st.redraw();}); slider(ctl,{label:"γ′ (eV)",min:0,max:0.15,step:0.005,value:g2,fmt:x=>x.toFixed(3)},v=>{g2=v;st.redraw();}); const out=readout(ctl);
    const E=x=>-2*g*Math.cos(x)+2*g2*Math.cos(2*x), V=x=>2*g*Math.sin(x)-4*g2*Math.sin(2*x), W=x=>2*g*Math.cos(x)-8*g2*Math.cos(2*x);
    function draw(){ const {ctx,w,h:H}=st,ww=(w-60)/3; const xt=[[-PI,"−π"],[0,"0"],[PI,"π"]];
      [[E,"E (eV)",[-2.4*g-.3,2.4*g+.5],C.blue],[V,"velocity",[-2.6*g-.2,2.6*g+.2],C.green],[x=>1/W(x),"1/curvature ∝ m*",[-6/g/2,6/g/2],C.red]].forEach(([f,t,yr,col],i)=>{ const A=Ax(ctx,{x:16+i*(ww+18),y:22,w:ww,h:H-52},[-PI,PI],yr); A.frame("ka",t,{xAxisAt:Math.max(yr[0],0),yAxisAt:0,xt,yt:[]}); A.clip(()=>{ let p=-PI; const xs=[],ys=[]; for(let j=0;j<=600;j++){const x=-PI+2*PI*j/600,y=f(x); xs.push(x); ys.push(i===2&&Math.abs(y)>12/g?NaN:y);} A.path(xs,ys,col,2.4); const y=f(ka); if(y>yr[0]&&y<yr[1]) A.dot(ka,y,C.orange,6); }); if(i===0) A.clip(()=>A.fn(x=>E(ka)+V(ka)*(x-ka),C.orange,1.4,[5,4],ka-1,ka+1)); });
      const v=V(ka)*Q*a*1e-9/HB, m=HB*HB/(W(ka)*Q*a*a*1e-18)/M0; out.innerHTML=`a = 0.4 nm · v<sub>g</sub> = ${sc(v,2)} m/s · m* = ${Math.abs(m)>50?"±∞ (inflection point)":m.toFixed(2)+" m₀"}${m<0&&Math.abs(m)<=50?` → hole with mass ${(-m).toFixed(2)} m₀`:""}`; } }});

// 2 · Fermi level vs temperature ----------------------------------------------------------------
SIMS.push({id:"eft", ch:"2", title:"Doped semiconductor: Fermi level and carriers against temperature", secs:["sec:2.doping","sec:2.EFT","sec:2.mass","xsec:B1","xsec:B2","xsec:B3"],
  intro:`n-type semiconductor. At each temperature the program solves neutrality, $n=p+N_D^+$, with Fermi–Dirac statistics and the factor 2 of the donors. Left: $E_F$ with respect to the bands. Right: $\\log n$ against $1000/T$.`,
  notice:[`Three regimes: freeze-out (slope $\\Delta E/2k_B$ or $\\Delta E/k_B$), saturation ($n=N_D$, flat), intrinsic (slope $E_g/2k_B$).`,`Raising the doping moves $E_F$ up at every $T$, and the intrinsic regime begins later.`,`With GaAs (large gap) the intrinsic regime is far beyond 700 K; with Ge it is already near.`],
  mount(box){ const MT={Si:{Eg:1.12,mc:1.08,mv:.81},Ge:{Eg:.66,mc:.55,mv:.37},GaAs:{Eg:1.424,mc:.067,mv:.473}}; let mt="Si",ld=15,dE=45,T0=300; const ctl=h("div","ctl"); const st=canvas(box,0.5,draw); 
    seg(ctl,"material",[["Si","Si"],["Ge","Ge"],["GaAs","GaAs"]],mt,v=>{mt=v;st.redraw();}); box.appendChild(ctl);
    slider(ctl,{label:"log₁₀ N<sub>D</sub> (cm⁻³)",min:13,max:17.5,step:0.1,value:ld,fmt:x=>x.toFixed(1)},v=>{ld=v;st.redraw();}); slider(ctl,{label:"E<sub>c</sub>−E<sub>D</sub> (meV)",min:5,max:300,step:1,value:dE,fmt:x=>x.toFixed(0)},v=>{dE=v;st.redraw();}); slider(ctl,{label:"T (K)",min:20,max:900,step:5,value:T0,fmt:x=>x.toFixed(0)},v=>{T0=v;st.redraw();}); const out=readout(ctl);
    const S=T=>{ const M=MT[mt],k=kTe(T),Nc=NN(M.mc,T),Nv=NN(M.mv,T),Nd=10**ld; const n=e=>Nc*Fh(e/k),p=e=>Nv*Fh((-M.Eg-e)/k),D=e=>Nd/(1+2*Math.exp(Math.min(600,(e+dE/1000)/k))); const e=bis(x=>n(x)-p(x)-D(x),-M.Eg-.1,.4); return {e,n:n(e),p:p(e),D:D(e)/Nd,mid:-M.Eg/2+.75*k*Math.log(M.mv/M.mc)}; };
    function draw(){ const {ctx,w,h:H}=st,M=MT[mt],W=w/2; const A=Ax(ctx,{x:44,y:18,w:W-62,h:H-52},[0,900],[-M.Eg-.08,.1]); A.frame("T (K)","energy (eV)",{xt:[[0,"0"],[300,"300"],[600,"600"],[900,"900"]],yt:[[0,"Ec"],[-M.Eg,"Ev"],[-M.Eg/2,"mid"]]});
      A.hline(0,C.ink,[1,0]); A.hline(-M.Eg,C.ink,[1,0]); A.hline(-dE/1000,C.red,[3,3]); const Ts=[],e=[],m=[],ns=[],nis=[]; for(let T=15;T<=900;T+=7){ const s=S(T); Ts.push(T); e.push(s.e); m.push(s.mid); ns.push(Math.log10(s.n)); nis.push(Math.log10(Math.sqrt(s.n*s.p)||1e-99)); }
      A.path(Ts,m,C.grey,1.4,[5,4]); A.path(Ts,e,C.blue,2.6); const s=S(T0); A.dot(T0,s.e,C.orange,6); legend(ctx,[[C.blue,"E<sub>F</sub>"],[C.red,"donor level",[3,3]],[C.grey,"intrinsic level",[5,4]]]);
      const B=Ax(ctx,{x:W+44,y:18,w:W-62,h:H-52},[0,20],[ld-4,ld+3]); B.frame("1000/T (1/K)","log₁₀ n",{xt:[[3.33,"300 K"],[10,"100 K"],[20,"50 K"]],yt:[[ld,"ND"]]}); B.hline(ld,"#c9c2b4"); B.clip(()=>{ B.path(Ts.map(t=>1000/t),nis,C.grey,1.4,[5,4]); B.path(Ts.map(t=>1000/t),ns,C.blue,2.6); B.dot(1000/T0,Math.log10(s.n),C.orange,6); });
      out.innerHTML=`T = ${T0} K: E<sub>c</sub> − E<sub>F</sub> = ${(-s.e*1000).toFixed(0)} meV · n = ${sc(s.n)} cm⁻³ · p = ${sc(s.p)} cm⁻³ · ionized donors ${(100*s.D).toFixed(1)} %`; } }});

// 3 · F1/2 ------------------------------------------------------------------------------------------
SIMS.push({id:"fhalf", ch:"2", title:"The function F₁/₂: how to read the graph", secs:["sec:2.nc","sec:2.degenerate","xsec:B2","xsec:B4"],
  intro:`$n=N_c\\,F_{1/2}(y)$ with $y=(E_F-E_c)/k_BT$. Choose the density: the program finds $y$ as you do on the graph, and compares it with the two approximations.`,
  notice:[`For $y<-2$ the exponential is good. For $y>5$ the power law $\\frac{4}{3\\sqrt\\pi}y^{3/2}$ is good. In between use the graph.`,`GaAs has a small $N_c$: at $10^{18}$ cm⁻³ the electrons are already degenerate, the holes are not.`],
  mount(box){ let l=18,car="c"; const ctl=h("div","ctl"); const st=canvas(box,0.52,draw); box.appendChild(ctl); const opts={c:["GaAs electrons",4.35e17],v:["GaAs holes",8.2e18],s:["Si electrons",2.8e19]};
    seg(ctl,"carriers",Object.entries(opts).map(([k,v])=>[k,v[0]]),car,v=>{car=v;st.redraw();}); slider(ctl,{label:"log₁₀ n (cm⁻³)",min:16,max:19.7,step:0.02,value:l,fmt:x=>x.toFixed(2)},v=>{l=v;st.redraw();}); const out=readout(ctl);
    function draw(){ const {ctx,w,h:H}=st; const A=Ax(ctx,{x:52,y:18,w:w-76,h:H-54},[-5,12],[-2.3,1.6]); A.frame("y = (EF − Ec)/kBT","F₁/₂ = n/Nc",{xt:[-4,-2,0,2,4,6,8,10].map(x=>[x,String(x).replace("-","−")]),yt:[[-2,"0.01"],[-1,"0.1"],[0,"1"],[1,"10"]]}); [-2,-1,0,1].forEach(y=>A.hline(y,"#ece6d8",[1,0]));
      const L=Math.log10; A.clip(()=>{ A.fn(y=>y/Math.LN10,C.orange,1.8,[6,4]); A.fn(y=>y>0.05?L(.7523*y**1.5):NaN,C.green,1.8,[6,4]); A.fn(y=>L(Fh(y)),C.blue,2.8); }); const n=10**l,Nc=opts[car][1],r=n/Nc,y=FhInv(r); A.clip(()=>{ A.path([-5,y],[L(r),L(r)],C.red,1.4,[3,3]); A.path([y,y],[L(r),-2.3],C.red,1.4,[3,3]); }); A.dot(y,L(r),C.red,6);
      legend(ctx,[[C.blue,"F₁/₂ (exact)"],[C.orange,"exp(y)",[6,4]],[C.green,"0.752 y<sup>3/2</sup>",[6,4]]]);
      const b=Math.log(r),d=(r/.7523)**(2/3); out.innerHTML=`n/N = ${r<.01?sc(r):r.toFixed(r<1?3:2)} → <b>y = ${y.toFixed(2)}</b>, ${y>0?"inside the band by":"in the gap, distance"} ${Math.abs(y*kTmeV).toFixed(0)} meV (300 K). Boltzmann would give ${b.toFixed(2)}, the power law ${d.toFixed(2)}. ${r<.1?"Boltzmann is fine.":y>5?"The power law is fine.":"Use the graph."}`; } }});

// 4 · superposition and dephasing -------------------------------------------------------------------
SIMS.push({id:"beats", ch:"3", title:"Coherent superposition in a well: motion, and its loss", secs:["sec:3.beats","sec:3.mixed","sec:3.relax","xsec:C1","xsec:C2","xsec:C3"],
  intro:`An electron in an infinite GaAs well of 10 nm, in $\\cos\\theta\\,\\psi_1+\\sin\\theta\\,\\psi_2$. The coherence $\\rho_{12}$ decays with $T_2$. Blue: probability density. The orange dot is $\\langle x\\rangle$.`,
  notice:[`With only one state ($\\theta=0$) nothing moves. The motion comes from the product of the two states: from $\\rho_{12}$.`,`When the coherence is lost the populations are the same, but the motion has stopped: the state is mixed, $\\mathrm{Tr}\\,\\rho^2<1$.`,`The period $T=h/\\Delta E$ is 24.6 fs, much shorter than the recombination time.`],
  mount(box){ let th=PI/4,T2=150,t=0; const T=24.56; const ctl=h("div","ctl"); const st=canvas(box,0.46,draw); box.appendChild(ctl); slider(ctl,{label:"weight of ψ₂",min:0,max:1,step:0.01,value:.5},v=>{th=Math.asin(Math.sqrt(v));t=0;}); slider(ctl,{label:"T₂ (fs)",min:20,max:1000,step:10,value:T2,fmt:x=>x>=1000?"∞":x.toFixed(0)},v=>{T2=v>=1000?1e9:v;}); const row=h("div","row"); ctl.appendChild(row); button(row,"Restart",()=>{t=0;}); const out=readout(ctl);
    animator(st,dt=>{ t+=dt*14; if(t>600) t=0; st.redraw(); });
    function draw(){ const {ctx,w,h:H}=st; const c2=Math.sin(th)**2,c1=1-c2,r=Math.sqrt(c1*c2)*Math.exp(-t/T2),cs=Math.cos(2*PI*t/T); const A=Ax(ctx,{x:30,y:18,w:w*.52-40,h:H-50},[0,10],[0,.42]); A.frame("x (nm)","|ψ|²",{xt:[[0,"0"],[5,"5"],[10,"10"]],yt:[]}); const p=(n,x)=>Math.sqrt(.2)*Math.sin(n*PI*x/10); const f=x=>c1*p(1,x)**2+c2*p(2,x)**2+2*r*cs*p(1,x)*p(2,x); fillUnder(ctx,A,f,0,10,"rgba(31,78,128,.16)"); A.fn(f,C.blue,2.6); const X=5-2*1.801*r*cs; A.dot(X,.012,C.orange,7);
      const B=Ax(ctx,{x:w*.52+34,y:18,w:w*.48-50,h:H-50},[0,300],[-2.2,2.2]); B.frame("t (fs)","⟨x⟩ − L/2 (nm)",{xAxisAt:0,xt:[[100,"100"],[200,"200"],[300,"300"]],yt:[[1.8,"1.8"],[-1.8,"−1.8"]]}); const am=2*1.801*Math.sqrt(c1*c2); B.clip(()=>{ B.fn(x=>-am*Math.exp(-x/T2)*Math.cos(2*PI*x/T),C.orange,1.8,null,0,300,900); B.fn(x=>am*Math.exp(-x/T2),C.grey,1.2,[4,4]); }); if(t<=300) B.vline(t,C.red);
      out.innerHTML=`t = ${t.toFixed(0)} fs · ρ₁₁ = ${c1.toFixed(2)}, ρ₂₂ = ${c2.toFixed(2)}, |ρ₁₂| = ${r.toFixed(3)} · Tr ρ² = ${(c1*c1+c2*c2+2*r*r).toFixed(3)}`; } }});

// 5 · gain ---------------------------------------------------------------------------------------------
SIMS.push({id:"gain", ch:"5", title:"Quasi-Fermi levels, transparency and gain in GaAs", secs:["sec:5.gain","sec:5.alpha","sec:5.transitions","sec:2.quasi","sec:7.bm","xsec:D3","xsec:B4","xsec:G3"],
  intro:`Bulk GaAs with $n=p$ injected carriers. Left: bands, occupation and quasi-Fermi levels (the gap is shortened). Right: $\\alpha=\\alpha_0(f_v-f_c)$ against photon energy; negative means gain (green).`,
  notice:[`Gain exists only between $E_g$ and $E_{Fc}-E_{Fv}$: check that the curve crosses zero exactly there.`,`Transparency at about $1.2\\times10^{18}$ cm⁻³: $E_{Fc}$ is inside the conduction band, $E_{Fv}$ still in the gap.`,`Make the holes lighter: transparency needs fewer carriers. This is what strain does in a quantum well.`,`At high density the edge of the absorption moves up: Burstein–Moss shift.`],
  mount(box){ let l=18.2,T=300,mv=.473; const mc=.067,Eg=1.424; const ctl=h("div","ctl"); const st=canvas(box,0.52,draw); box.appendChild(ctl); slider(ctl,{label:"log₁₀ n (cm⁻³)",min:16.5,max:19,step:0.02,value:l,fmt:x=>x.toFixed(2)},v=>{l=v;st.redraw();}); slider(ctl,{label:"T (K)",min:77,max:400,step:1,value:T,fmt:x=>x.toFixed(0)},v=>{T=v;st.redraw();}); slider(ctl,{label:"hole mass (m₀)",min:.067,max:.6,step:.001,value:mv,fmt:x=>x.toFixed(3)},v=>{mv=v;st.redraw();}); const out=readout(ctl);
    function draw(){ const {ctx,w,h:H}=st,k=kTe(T),n=10**l,yc=FhInv(n/NN(mc,T)),yp=FhInv(n/NN(mv,T)),ec=yc*k,ev=yp*k; const mr=mc*mv/(mc+mv); const W=w*.42; const gp=.16; 
      const A=Ax(ctx,{x:20,y:18,w:W-30,h:H-50},[-1,1],[-.2,.62]); const Ec=x=>gp+.45*x*x, Ev=x=>-.45*x*x*mc/mv; A.clip(()=>{ // occupied electrons and holes
          for(let i=0;i<34;i++){ const e=i*.008; const f=1/(1+Math.exp((e-ec)/k)),g=1/(1+Math.exp((e-ev)/k)); const xe=Math.sqrt(e/.45),xh=Math.sqrt(e/.45*mv/mc); ctx.globalAlpha=f; ctx.fillStyle=C.blue; ctx.fillRect(A.X(-xe),A.Y(gp+e)-2.2,A.X(xe)-A.X(-xe),3.2); ctx.globalAlpha=g; ctx.fillStyle=C.red; const a=Math.max(-1,-xh),b=Math.min(1,xh); ctx.fillRect(A.X(a),A.Y(-e)-1,A.X(b)-A.X(a),3.2); } ctx.globalAlpha=1; A.fn(Ec,C.blue,2.4); A.fn(Ev,C.red,2.4); });
      A.path([-1,1],[gp+ec,gp+ec],C.blue,1.6,[6,4]); A.path([-1,1],[-ev,-ev],C.red,1.6,[6,4]); A.text(-.98,gp+ec+.012,"EFc",C.blue); A.text(-.98,-ev-.034,"EFv",C.red); ctx.fillStyle=C.muted; ctx.font="12px system-ui"; ctx.fillText("electrons (blue), holes (red)",24,H-8);
      const B=Ax(ctx,{x:W+50,y:18,w:w-W-66,h:H-54},[1.38,1.66],[-2500,5500]); B.frame("ħω (eV)","α (cm⁻¹)",{xAxisAt:0,xt:[[1.4,"1.40"],[1.5,"1.50"],[1.6,"1.60"]],yt:[[-2000,"−2000"],[2000,"2000"],[4000,"4000"]]});
      const a0=E=>E>Eg?1.1e4*Math.sqrt(E-Eg)*Math.pow(mr/.0587,1.5):0, al=E=>{ const x=E-Eg; if(x<=0) return 0; const e2=x*mr/mc,e1=x*mr/mv; return a0(E)*(1/(1+Math.exp((-e1+ev)/k*1))-1/(1+Math.exp((e2-ec)/k))); };
      // f_v(E1): E1=Ev-e1, EFv=Ev-ev -> (E1-EFv)=ev-e1
      const sep=ec+ev; if(sep>0) fillUnder(ctx,B,E=>Math.min(0,al(E)),Eg,Eg+sep,"rgba(46,139,87,.35)"); B.clip(()=>{ B.fn(a0,C.grey,1.6,[5,4]); B.fn(al,C.blue,2.6); }); B.vline(Eg,"#b9b2a4"); if(sep>-.03) B.vline(Eg+sep,C.green); legend(ctx,[[C.grey,"no carriers",[5,4]],[C.blue,"with carriers"],[C.green,"E<sub>Fc</sub> − E<sub>Fv</sub>",[4,4]]]);
      out.innerHTML=`n = p = ${sc(n)} cm⁻³ · E<sub>Fc</sub> − E<sub>c</sub> = ${(ec*1e3).toFixed(0)} meV · E<sub>Fv</sub> − E<sub>v</sub> = ${(-ev*1e3).toFixed(0)} meV · E<sub>Fc</sub> − E<sub>Fv</sub> − E<sub>g</sub> = <b>${(sep*1e3).toFixed(0)} meV</b> → ${sep>0?"inverted: gain":"no gain"}`; } }});

// 6 · recombination ----------------------------------------------------------------------------------------
SIMS.push({id:"recomb", ch:"5", title:"Recombination: low and strong injection, light on and off", secs:["sec:5.dynamics","sec:5.bimol","sec:5.nonrad","xsec:E1","xsec:E2"],
  intro:`p-type GaAs, $p_0=10^{17}$ cm⁻³, $B=2\\times10^{-10}$ cm³/s ($\\tau=50$ ns). The light is on from 0 to $t_{on}$. The full equation is integrated numerically; the dashed line is the low-injection solution.`,
  notice:[`Low injection: exponential rise to $G\\tau$ and exponential decay, with the same $\\tau$.`,`Increase $G$ until $\\Delta n>p_0$: the plateau is lower than $G\\tau$ and the first part of the decay is faster than exponential.`,`In the logarithmic plot an exponential is a straight line; at the end the decay always becomes one.`],
  mount(box){ let lg=22.5,ton=250,log=0; const B0=2e-10,p0=1e17,tau=1/(B0*p0); const ctl=h("div","ctl"); const st=canvas(box,0.5,draw); box.appendChild(ctl); slider(ctl,{label:"log₁₀ G (cm⁻³s⁻¹)",min:21,max:26.5,step:.05,value:lg,fmt:x=>x.toFixed(2)},v=>{lg=v;st.redraw();}); slider(ctl,{label:"t<sub>on</sub> (ns)",min:10,max:400,step:5,value:ton,fmt:x=>x.toFixed(0)},v=>{ton=v;st.redraw();}); seg(ctl,"vertical scale",[[0,"linear"],[1,"logarithmic"]],0,v=>{log=v;st.redraw();}); const out=readout(ctl);
    function draw(){ const {ctx,w,h:H}=st,G=10**lg; let x=0,mx=0; const ts=[],ys=[],dt=.02e-9; let i=0; for(let t=0;t<=700e-9;t+=dt,i++){ if(i%50===0){ts.push(t*1e9);ys.push(x);} const g=t<ton*1e-9?G:0; const f=z=>g-B0*(p0*z+z*z); const k1=f(x),k2=f(x+k1*dt/2); x+=k2*dt; if(x>mx) mx=x; }
      const low=t=>t<ton?G*tau*(1-Math.exp(-t/(tau*1e9))):G*tau*(1-Math.exp(-ton/(tau*1e9)))*Math.exp(-(t-ton)/(tau*1e9)); const lm=Math.max(mx,Math.min(3*mx,G*tau)); const L=Math.log10; const A=Ax(ctx,{x:54,y:18,w:w-78,h:H-52},[0,700],log?[L(mx)-5,L(lm)+.3]:[0,lm*1.12]); const v=z=>log?(z>0?L(z):NaN):z; const pt=log?[0,1,2,3,4].map(j=>Math.floor(L(lm))-j).map(e=>[e,"10"+sup(e)]):[[G*tau,"Gτ"]].filter(z=>z[0]<lm*1.1); A.frame("t (ns)","Δn (cm⁻³)",{xt:[[0,"0"],[200,"200"],[400,"400"],[600,"600"]],yt:pt});
      ctx.save(); ctx.fillStyle="rgba(217,130,43,.12)"; ctx.fillRect(A.X(0),A.r.y,A.X(ton)-A.X(0),A.r.h); ctx.restore(); A.clip(()=>{ A.fn(t=>v(low(t)),C.grey,1.7,[6,4],0,700,700); A.path(ts,ys.map(v),C.blue,2.6); }); A.hline(v(p0),C.red,[3,3]); if(v(p0)<A.yr[1]&&v(p0)>A.yr[0]) A.text(690,v(p0),"p₀",C.red,"right"); legend(ctx,[[C.blue,"full equation"],[C.grey,"low-injection formula",[6,4]]]);
      out.innerHTML=`maximum Δn = ${sc(mx)} cm⁻³ = ${(mx/p0)<.01?sc(mx/p0):(mx/p0).toFixed(2)} p₀ → ${mx/p0<.1?"<b>low injection</b>: the formula works":mx/p0>5?"<b>strong injection</b>":"intermediate"} · Gτ = ${sc(G*tau)}`; } }});

// 7 · well --------------------------------------------------------------------------------------------------
SIMS.push({id:"well", ch:"6", title:"Quantum well: levels, wave functions, absorption staircase", secs:["sec:6.envelope","sec:6.levels","sec:6.dos","sec:6.abs","sec:6.exc","xsec:F1","xsec:F3","xsec:F5"],
  intro:`GaAs well between Al₍ₓ₎Ga₍₁₋ₓ₎As barriers of finite height (65 % of the gap difference in the conduction band). Left: electron levels and envelopes, calculated exactly. Right: absorption steps of the well (heavy holes), with the exciton if you want.`.replace("₍ₓ₎","$_x$").replace("₍₁₋ₓ₎","$_{1-x}$"),
  notice:[`Levels go as $1/L^2$ only for infinite barriers (red dashes): with real barriers they are lower, because the wave enters the barrier.`,`A thin well has only one level. More levels appear when the well is wide or deep.`,`Each step corresponds to $n_c=n_v$: the selection rule.`,`The exciton line is below the first step.`],
  mount(box){ let L=8,x=.3,ex=1; const ctl=h("div","ctl"); const st=canvas(box,0.52,draw); box.appendChild(ctl); slider(ctl,{label:"L (nm)",min:2,max:20,step:.25,value:L},v=>{L=v;st.redraw();}); slider(ctl,{label:"x of the barriers",min:.1,max:.45,step:.01,value:x},v=>{x=v;st.redraw();}); seg(ctl,"exciton",[[1,"yes"],[0,"no"]],1,v=>{ex=v;st.redraw();}); const out=readout(ctl);
    const lev=(m,V)=>{ const r=[]; const k0=Math.sqrt(2*m*M0*V*1e-3*Q)/HB*1e-9; const th=k0*L/2; for(let n=1;n<20;n++){ const lo=(n-1)*PI/2,hi=n*PI/2; if(lo>=th) break; const f=z=>{ const q=Math.sqrt(Math.max(0,th*th-z*z)); return n%2?z*Math.sin(z)-q*Math.cos(z):-z*Math.cos(z)-q*Math.sin(z); }; const z=bis(f,lo+1e-9,Math.min(hi,th)-1e-9); r.push({E:V*(z/th)**2,k:2*z/L,q:Math.sqrt(th*th-z*z)*2/L,n}); } return r; };
    function draw(){ const {ctx,w,h:H}=st; const dEg=(1.266*x+.266*x*x)*1e3,Vc=.65*dEg,Vv=.35*dEg,ce=lev(.067,Vc),ho=lev(.45,Vv); const W=w/2; const A=Ax(ctx,{x:40,y:16,w:W-54,h:H-46},[-16,16],[-20,Vc*1.25]); A.frame("z (nm)","energy (meV)",{xt:[[-10,"−10"],[0,"0"],[10,"10"]],yt:[[0,"0"],[Vc,Vc.toFixed(0)]]}); A.path([-16,-L/2,-L/2,L/2,L/2,16],[Vc,Vc,0,0,Vc,Vc],C.ink,2.2); const cols=[C.blue,C.orange,C.green,C.purple]; const s=Vc*.13;
      ce.forEach((l,i)=>{ const col=cols[i%4]; A.path([-16,16],[l.E,l.E],col,1,[2,3]); const g=z=>{ const a=Math.abs(z)<L/2; const o=l.n%2?Math.cos(l.k*z):Math.sin(l.k*z); if(a) return o; const e=l.n%2?Math.cos(l.k*L/2):Math.sign(z)*Math.sin(l.k*L/2); return e*Math.exp(-l.q*(Math.abs(z)-L/2)); }; A.fn(z=>l.E+s*g(z),col,2.2); const inf=E1w(.067,L)*l.n**2; if(inf<Vc*1.2) A.path([L/2+.5,L/2+4],[inf,inf],C.red,1.5,[4,3]); });
      const B=Ax(ctx,{x:W+34,y:16,w:W-50,h:H-46},[1.4,1.424+dEg/1e3+.05],[0,Math.max(2.4,Math.min(ce.length,ho.length)+1.3)]); B.frame("ħω (eV)","absorption",{xt:[[1.424,"Eg"],[1.55,"1.55"],[1.7,"1.70"]].filter(t=>t[0]<B.xr[1]),yt:[]}); const st2=[]; for(let i=0;i<Math.min(ce.length,ho.length);i++) st2.push(1.424+(ce[i].E+ho[i].E)/1e3); const g=.004; const abs=E=>st2.reduce((a,e)=>a+1/(1+Math.exp(-(E-e)/g))+(ex?1.1*Math.exp(-(((E-e+.009)/.0045)**2)):0),0); B.clip(()=>{ B.fn(E=>E>1.424?2.2*Math.sqrt(E-1.424)*1.6:0,C.grey,1.5,[5,4]); B.fn(abs,C.blue,2.5,null,undefined,undefined,900); }); legend(ctx,[[C.blue,"well"],[C.grey,"bulk (arb.)",[5,4]],[C.red,"level with infinite barriers",[4,3]]]);
      out.innerHTML=`${ce.length} electron level${ce.length>1?"s":""}: ${ce.map(l=>l.E.toFixed(0)).join(", ")} meV (infinite barriers: ${E1w(.067,L).toFixed(0)} meV for n = 1) · first transition ${st2.length?st2[0].toFixed(3)+" eV = "+(1239.84/st2[0]).toFixed(0)+" nm":"—"}`; } }});

// 8 · LED ------------------------------------------------------------------------------------------------------
SIMS.push({id:"abc", ch:"7", title:"LED: the ABC model, overflow and leakage", secs:["sec:7.int","sec:7.dh","sec:7.over","sec:7.leak","xsec:G1","xsec:G3","xsec:G4"],
  intro:`GaAs-like active layer with barriers $E_B$. Left: internal efficiency against current density from $R=An+Bn^2+Cn^3$ (B = 10⁻¹⁰ cm³/s). Right: electron distribution in the band at the chosen current; the red part is above the barrier.`,
  notice:[`Low current: defects. High current: Auger. The maximum is where the two losses are equal.`,`A thinner layer gives a higher density at the same current: the maximum moves to lower $J$, and overflow comes sooner.`,`Lower the barrier or raise $T$: the red tail (leakage) grows exponentially, well before overflow.`],
  mount(box){ let la=7.3,lc=-29,d=.1,Eb=200,lj=3,T=300; const B0=1e-10; const ctl=h("div","ctl"); const st=canvas(box,0.5,draw); box.appendChild(ctl);
    [["log₁₀ J (A/cm²)",0,5.3,.05,lj,v=>lj=v],["thickness d (µm)",.01,.3,.01,d,v=>d=v],["log₁₀ A (s⁻¹)",6,9,.1,la,v=>la=v],["log₁₀ C (cm⁶/s)",-31,-28,.1,lc,v=>lc=v],["barrier E<sub>B</sub> (meV)",60,350,5,Eb,v=>Eb=v],["T (K)",250,400,5,T,v=>T=v]].forEach(([lb,a,b,s,v,f])=>slider(ctl,{label:lb,min:a,max:b,step:s,value:v,fmt:x=>s>=1?x.toFixed(0):x.toFixed(2)},z=>{f(z);st.redraw();})); const out=readout(ctl);
    const nJ=J=>bis(x=>{ const n=10**x; return 10**la*n+B0*n*n+10**lc*n**3-J/(1.602e-19*d*1e-4); },12,21);
    function draw(){ const {ctx,w,h:H}=st,W=w*.54; const eta=n=>B0*n/(10**la+B0*n+10**lc*n*n); const A=Ax(ctx,{x:44,y:18,w:W-60,h:H-52},[0,5.3],[0,1.02]); A.frame("J (A/cm²)","η int",{xt:[[0,"1"],[1,"10"],[2,"10²"],[3,"10³"],[4,"10⁴"],[5,"10⁵"]],yt:[[.5,"0.5"],[1,"1"]]}); const Nc=NN(.067,T),k=kTe(T)*1e3; const n=10**nJ(10**lj),ef=FhInv(n/Nc)*k,nov=Nc*Fh(Eb/k),Jov=1.602e-19*d*1e-4*(10**la*nov+B0*nov**2+10**lc*nov**3),lo=Math.log10(Jov); if(lo<5.3){ ctx.save(); ctx.fillStyle="rgba(176,58,46,.12)"; ctx.fillRect(A.X(Math.max(0,lo)),A.r.y,A.X(5.3)-A.X(Math.max(0,lo)),A.r.h); ctx.restore(); A.text(5.25,.04,"overflow",C.red,"right"); } A.fn(j=>eta(10**nJ(10**j)),C.blue,2.6,null,0,5.3,120); A.dot(lj,eta(n),C.orange,6);
      const D=Ax(ctx,{x:W+34,y:18,w:w-W-50,h:H-52},[0,Math.max(420,Eb*1.25)],[0,1.08]); const f=E=>Math.sqrt(E)/(1+Math.exp((E-ef)/k)); let m=0; for(let E=0;E<700;E+=2) m=Math.max(m,f(E)); D.frame("E − Ec (meV)","electrons",{xt:[[0,"0"],[200,"200"],[400,"400"]],yt:[]}); fillUnder(ctx,D,E=>f(E)/m,0,Eb,"rgba(31,78,128,.22)"); fillUnder(ctx,D,E=>f(E)/m,Eb,D.xr[1],"rgba(176,58,46,.65)"); D.fn(E=>f(E)/m,C.blue,2.2); D.vline(Eb,C.red); if(ef>0) D.vline(ef,C.green); legend(ctx,[[C.red,"barrier",[4,4]],[C.green,"E<sub>Fc</sub>",[4,4]]]);
      const nb=Nc*Math.exp(-(Eb-ef)/k),Jl=1.602e-19*nb*Math.sqrt(100/5e-9); out.innerHTML=`n = ${sc(n)} cm⁻³ · η<sub>int</sub> = ${(100*eta(n)).toFixed(0)} % · E<sub>Fc</sub> − E<sub>c</sub> = ${ef.toFixed(0)} meV · J<sub>ov</sub> = ${sc(Jov)} A/cm² · ${ef<Eb-k?`J<sub>leak</sub> ≈ ${sc(Jl)} A/cm² (${(100*Jl/10**lj).toFixed(Jl/10**lj<.1?2:0)} % of J)`:"<b>the active region overflows</b>"}`; } }});

// 9 · escape cone ------------------------------------------------------------------------------------------------
SIMS.push({id:"cone", ch:"7", title:"The escape cone", secs:["sec:7.cone","sec:7.ext","xsec:G2"],
  intro:`Rays emitted in all directions by a point inside the semiconductor ($n_1$), under a flat surface with a medium $n_2$ outside. Green: rays that leave. Red: total reflection.`,
  notice:[`With $n_1=3.5$ in air only a cone of about $17^\\circ$ leaves.`,`A plastic with $n_2=1.5$ opens the cone: this is the lens of every LED (it must be a dome, otherwise the light is trapped in the plastic).`,`In three dimensions the fraction is $\\frac12(1-\\cos\\theta_c)$, much smaller than the angle suggests.`],
  mount(box){ let n1=3.5,n2=1; const ctl=h("div","ctl"); const st=canvas(box,0.5,draw); box.appendChild(ctl); slider(ctl,{label:"n₁ (semiconductor)",min:1.6,max:4,step:.05,value:n1},v=>{n1=v;st.redraw();}); slider(ctl,{label:"n₂ (outside)",min:1,max:1.6,step:.05,value:n2},v=>{n2=v;st.redraw();}); const out=readout(ctl);
    function draw(){ const {ctx,w,h:H}=st,ys=H*.42,x0=w/2,y0=H*.8,d=y0-ys,tc=Math.asin(Math.min(1,n2/n1)); ctx.fillStyle="#e4e9f0"; ctx.fillRect(0,ys,w,H-ys); ctx.fillStyle=n2>1.05?"#f7ecd2":"#fffdf8"; ctx.fillRect(0,0,w,ys); ctx.strokeStyle=C.ink; ctx.beginPath(); ctx.moveTo(0,ys); ctx.lineTo(w,ys); ctx.stroke(); ctx.fillStyle="rgba(46,139,87,.18)"; ctx.beginPath(); ctx.moveTo(x0,y0); ctx.lineTo(x0-d*Math.tan(tc),ys); ctx.lineTo(x0+d*Math.tan(tc),ys); ctx.closePath(); ctx.fill();
      for(let i=-12;i<=12;i++){ const t=i*6.2*PI/180; const X=x0+d*Math.tan(t); const s=n1/n2*Math.sin(t); const ok=Math.abs(s)<1; ctx.strokeStyle=ok?C.green:C.red; ctx.lineWidth=ok?2:1.1; ctx.globalAlpha=ok?1:.55; ctx.beginPath(); ctx.moveTo(x0,y0); ctx.lineTo(X,ys); if(ok){ const t2=Math.asin(s),len=ys*1.2; ctx.lineTo(X+len*Math.sin(t2),ys-len*Math.cos(t2)); } else ctx.lineTo(X+Math.sign(t)*Math.tan(Math.abs(t))*(H-ys),H); ctx.stroke(); } ctx.globalAlpha=1; ctx.fillStyle=C.orange; ctx.beginPath(); ctx.arc(x0,y0,6,0,2*PI); ctx.fill(); ctx.fillStyle=C.ink; ctx.font="13px system-ui"; ctx.fillText("n₂ = "+n2.toFixed(2),12,20); ctx.fillText("n₁ = "+n1.toFixed(2),12,H-12);
      const T=1-((n1-n2)/(n1+n2))**2, F=.25*(n2/n1)**2*T; out.innerHTML=`θ<sub>c</sub> = ${(tc*180/PI).toFixed(1)}° · fraction in the cone ½(1−cos θ<sub>c</sub>) = ${(50*(1-Math.cos(tc))).toFixed(2)} % · with Fresnel reflection F ≈ <b>${(100*F).toFixed(2)} %</b>`; } }});

// 10 · DFB -----------------------------------------------------------------------------------------------------------
SIMS.push({id:"dfb", ch:"9", title:"DFB laser: transmission, gain and threshold", secs:["sec:9.plot","sec:9.uni","sec:9.shift","sec:9.th","sec:9.lab","xsec:H1","xsec:H2","xsec:H3"],
  intro:`$T=1/|M_{22}|^2$ against the detuning $\\Delta\\beta L$, for a grating with a phase jump $\\varphi$ in the centre ($\\varphi=0$: uniform; $\\varphi=\\pi$: $\\lambda/4$ shift). Raise the gain slowly and look for the first peak that goes to infinity.`,
  notice:[`Uniform, $qL=\\pi$: two symmetric modes at $\\Delta\\beta L=\\pm4.26$, threshold $gL=1.17$.`,`$\\lambda/4$ shift: one mode in the centre, threshold $gL=0.59$, half of the uniform one.`,`Values of the phase between 0 and $\\pi$: one mode, but not in the centre.`,`A peak above 1 is only amplification. Beyond the threshold the formula gives finite values again, but they have no physical meaning.`,`Increase $qL$: wider stop band, lower thresholds.`],
  mount(box){ let g=0,phi=0,qL=PI; const ctl=h("div","ctl"); const st=canvas(box,0.5,draw); seg(ctl,"grating",[["0","uniform"],["1","λ/4 shift"],["0.5","φ = π/2"]],"0",v=>{phi=+v*PI;sp.set(+v);}); box.appendChild(ctl); slider(ctl,{label:"gain g·L",min:0,max:3,step:.01,value:g},v=>{g=v;st.redraw();}); const sp=slider(ctl,{label:"φ / π",min:0,max:1,step:.01,value:0},v=>{phi=v*PI;st.redraw();}); slider(ctl,{label:"q·L",min:.5,max:6,step:.05,value:qL},v=>{qL=v;st.redraw();}); const out=readout(ctl);
    // complex helpers
    const mul=(a,b)=>[a[0]*b[0]-a[1]*b[1],a[0]*b[1]+a[1]*b[0]], div=(a,b)=>{const d=b[0]*b[0]+b[1]*b[1];return [(a[0]*b[0]+a[1]*b[1])/d,(a[1]*b[0]-a[0]*b[1])/d];}, csqrt=a=>{const r=Math.hypot(a[0],a[1]);const x=Math.sqrt((r+a[0])/2),y=Math.sign(a[1]||1)*Math.sqrt((r-a[0])/2);return [x,y];}, ch=a=>[Math.cosh(a[0])*Math.cos(a[1]),Math.sinh(a[0])*Math.sin(a[1])], sh=a=>[Math.sinh(a[0])*Math.cos(a[1]),Math.cosh(a[0])*Math.sin(a[1])];
    const M22=(D,G)=>{ const d=[D/2,-G/4],q=qL/2; const d2=mul(d,d); let y=csqrt([q*q-d2[0],-d2[1]]); if(Math.hypot(...y)<1e-6) y=[1e-6,0]; const y2=mul(y,y),C1=ch(y),S1=sh(y),C2=mul(C1,C1),S2=mul(S1,S1); const e=[q*q*Math.cos(phi)-d2[0],-q*q*Math.sin(phi)-d2[1]]; const t2=mul(S2,div(e,y2)); const s2=[2*mul(S1,C1)[0],2*mul(S1,C1)[1]]; const t3=mul(mul([0,-1],div(d,y)),s2); return [C2[0]+t2[0]+t3[0],C2[1]+t2[1]+t3[1]]; };
    const T=(D,G)=>{ const m=M22(D,G); return 1/(m[0]*m[0]+m[1]*m[1]); };
    let key="",thr=null; function first(){ const kk=qL.toFixed(2)+phi.toFixed(3); if(kk===key) return thr; key=kk; let S=[]; for(let D=-12;D<=12;D+=1) for(let G=.05;G<6;G+=.4){ let x=[D,G]; for(let i=0;i<25;i++){ const f=M22(...x),e=1e-5,fx=M22(x[0]+e,x[1]),fy=M22(x[0],x[1]+e); const a=(fx[0]-f[0])/e,b=(fy[0]-f[0])/e,c=(fx[1]-f[1])/e,d=(fy[1]-f[1])/e,dt=a*d-b*c; if(!dt) break; x=[x[0]-(d*f[0]-b*f[1])/dt,x[1]-(a*f[1]-c*f[0])/dt]; if(Math.abs(x[0])>30||Math.abs(x[1])>30) break; } const r=M22(...x); if(Math.hypot(...r)<1e-7&&x[1]>0&&x[1]<9&&!S.some(s=>Math.hypot(s[0]-x[0],s[1]-x[1])<.01)) S.push(x); } S.sort((a,b)=>a[1]-b[1]); thr=S.slice(0,3); return thr; }
    function draw(){ const {ctx,w,h:H}=st; const A=Ax(ctx,{x:52,y:18,w:w-74,h:H-52},[-14,14],[-3,3.2]); A.frame("Δβ·L","T",{xt:[-10,-5,0,5,10].map(x=>[x,String(x).replace("-","−")]),yt:[[-2,"0.01"],[0,"1"],[2,"100"]]}); ctx.save(); ctx.fillStyle="rgba(31,78,128,.08)"; ctx.fillRect(A.X(-qL),A.r.y,A.X(qL)-A.X(-qL),A.r.h); ctx.restore(); A.hline(0,"#b9b2a4",[3,3]); A.clip(()=>A.fn(D=>Math.log10(T(D,g)),C.blue,2.4,null,-14,14,1400)); const S=first(); S.slice(0,2).forEach((s,i)=>{ if(Math.abs(s[0])<14){ A.vline(s[0],i&&s[1]-S[0][1]>.01?C.grey:C.red,[2,4]); } }); A.text(-qL+.2,-2.8,"stop band",C.muted);
      const s0=S[0],tw=S[1]&&Math.abs(S[1][1]-s0[1])<.005; out.innerHTML= s0?`first threshold: g·L = <b>${s0[1].toFixed(2)}</b> at Δβ·L = ${tw?"±"+Math.abs(s0[0]).toFixed(2)+" (two modes)":Math.abs(s0[0])<.005?"0":s0[0].toFixed(2)} · next mode at g·L = ${(tw?S[2]:S[1])?(tw?S[2]:S[1])[1].toFixed(2):"—"} · now g·L = ${g.toFixed(2)}: ${g<=0?"passive grating":g<s0[1]-.02?"amplifier, below threshold":g<s0[1]+.02?"<b>at threshold: T → ∞</b>":"beyond threshold: the laser is on"}`:""; } }});
// ---------------- public API ----------------
const byId = Object.fromEntries(SIMS.map(s=>[s.id,s]));
function mount(id, el, renderMath){
  const s=byId[id]; if(!s){ el.textContent="Unknown simulation"; return; }
  el.innerHTML=""; el.classList.add("sim");
  el.appendChild(h("p","sim-intro",s.intro));
  const stage=h("div","sim-stage"); el.appendChild(stage);
  s.mount(stage);
  const nb=h("div","sim-notice"); nb.innerHTML="<h4>What to notice</h4><ul>"+s.notice.map(x=>"<li>"+x+"</li>").join("")+"</ul>"; el.appendChild(nb);
  renderMath&&renderMath(el.querySelector(".sim-intro")); renderMath&&renderMath(nb);
  el.querySelectorAll(".sl-l").forEach(x=>{});
}
function forSections(labels){ const set=new Set(labels||[]); return SIMS.filter(s=>s.secs.some(l=>set.has(l))); }
window.SSP_LAB = {sims:SIMS, byId, mount, forSections};
})();
