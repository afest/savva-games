'use strict';
/* ---------- Буквы: «Нарисуй букву» и «Весь алфавит» ----------
   Этап в цепочке машины — первая буква её названия (С, П, Э, Т, А, С). Отдельный режим «Буквы» — из меню.
   Ход этапа: голос называет цвет → ребёнок находит его в палитре → обводит букву по контуру
   (без подсказки пути: ребёнок сам ведёт внутри контура) → второй раз сам, без контура, с бледной точкой начала.
   Рядом с буквой — 1…5 звёзд, от 2 — засчитано. Кнопка 🧽 стирает рисунок; после неудачи стирает сам ребёнок.
   Прописи — js/letters-strokes.js. Берёт из index.html: say, hush, SFX, tone, svgEl, toSvg, sparkle, confetti,
   tween, wait, runId, stage, setStep, goNext, vehMarkup, applyPaint, COLORS, VEH, snd, pick, shuffle.

   Проверка «похоже» (scoreInk) — без библиотек, по точкам:
   - покрытие: какая доля точек прописи лежит не дальше R от линии пальца (и у каждого штриха отдельно);
   - точность: какая доля линии пальца лежит не дальше R2 от прописи (каракули мимо — не засчитываются);
   - «вдоль»: линия идёт по направлению штриха, а не мечется поперёк (каракуля зигзагом по контуру);
   - длина: линия не длиннее двух длин буквы;
   - порядок штрихов считается (ltOrderOk), но на оценку не влияет.
   Похожесть = покрытие × точность × «вдоль» × штраф за длину; из неё — 1…5 звёзд рядом с буквой.
   Без контура буква может выйти сдвинутой и другого размера: считаем и как есть, и после подгонки
   рамки рисунка к рамке буквы, берём лучшее. Пороги — LT_PASS, откалиброваны tests/calibrate-letters.js. */
const LT={S:4.2,CX:500,TOP:120,R:14,R2:14};
// пороги — tests/calibrate-letters.js (перекалибровка 08.12 после каракули зигзагом по контуру):
// линия до двух длин буквы — без штрафа (обвёл дважды). Оценка — звёздочки (Pavel 08.12: не цифры, а звёзды):
// похожесть ≥ .65 / .73 / .81 / .88 → 2 / 3 / 4 / 5 звёзд, ниже — 1 звезда и «ещё раз». Засчитано от 2 звёзд.
// Штрих пройден меньше чем на 60% — 1 звезда: буквы без штриха нет. Порядок штрихов не проверяется.
const LT_PASS={strokeMin:.6,len:2};
const LT_STARS=[.65,.73,.81,.88];
const LT_STROKE_DONE=.75;   // штрих обведён — искорка на его конце

(function(){
  const css=`
.lt-paper{fill:#fff}
.lt-guide{fill:none;stroke:#E8DFCF;stroke-width:17;stroke-linecap:round;stroke-linejoin:round;transition:opacity .5s}
.lt-ghost{fill:none;stroke:#E8DFCF;stroke-width:17;stroke-linecap:round;stroke-linejoin:round;opacity:.55}
.lt-ink{fill:none;stroke-width:10;stroke-linecap:round;stroke-linejoin:round}
.lt-start{fill:#FB8C00;opacity:.4}
.lt-score{transition:opacity .3s}
.lt-score text{font-size:72px;text-anchor:middle;dominant-baseline:central;fill:#E5DCCB}
.lt-score text.on{fill:#FFC107}
.lt-erase.hint{animation:hop 1.1s ease-in-out infinite;box-shadow:0 7px 0 rgba(0,0,0,.12),0 0 0 6px #FFB74D}
.abc-k s{position:absolute;left:0;right:0;bottom:3px;font-size:13px;letter-spacing:-1px;text-decoration:none;color:#FFC107;line-height:1}
.lt-erase{position:absolute;right:22px;bottom:22px;width:100px;height:100px;border-radius:50%;border:none;background:#fff;box-shadow:0 7px 0 rgba(0,0,0,.12);font-size:52px;padding:0;line-height:1}
.lt-erase:active{transform:translateY(4px)}
.lt-box{fill:none;stroke:#d9cfbd;stroke-width:1.2;stroke-dasharray:4 4}
.sw.hint{animation:hop 1.1s ease-in-out infinite}
.card.citycard{grid-column:auto}
.abcmini{height:138px;display:flex;align-items:center;justify-content:center;font-size:76px;font-weight:900;letter-spacing:-2px}
.abcmini span:nth-child(1){color:#E53935}.abcmini span:nth-child(2){color:#1E58C8}.abcmini span:nth-child(3){color:#43A047}
.abc{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:26px;padding-bottom:20px}
.abc h1{margin:0;font-size:38px;font-weight:800}
.abc-grid{display:grid;grid-template-columns:repeat(11,78px);gap:12px}
.abc-k{position:relative;height:88px;border-radius:22px;border:none;background:#fff;box-shadow:0 6px 0 rgba(0,0,0,.1);font-size:52px;font-weight:900;color:#2b2633;padding:0}
.abc-k:active{transform:translateY(4px)}
.abc-k.done{background:#FFF0C2}
.abc-k i{position:absolute;top:-10px;right:-8px;font-size:26px;font-style:normal}
.abc-k.hint{animation:hop 1.1s ease-in-out infinite;box-shadow:0 6px 0 rgba(0,0,0,.1),0 0 0 5px #FFB74D}`;
  const s=document.createElement('style'); s.textContent=css; document.head.appendChild(s);
})();

/* ---------- геометрия прописи ---------- */
let ltMeasure=null;
function ltSample(d){
  if(!ltMeasure){ ltMeasure=document.createElementNS(NS,'svg'); ltMeasure.setAttribute('style','position:absolute;left:-9px;top:-9px;width:1px;height:1px;overflow:hidden'); document.body.appendChild(ltMeasure); }
  const p=svgEl('path',{d},ltMeasure), L=p.getTotalLength(), n=Math.max(1,Math.ceil(L/2)), pts=[];
  for(let i=0;i<=n;i++){ const q=p.getPointAtLength(L*i/n); pts.push([q.x,q.y]); }
  p.remove();
  return {d,pts,len:L,dot:L<4};
}
const LT_GLYPH={};
function ltGlyph(ch){
  if(LT_GLYPH[ch]) return LT_GLYPH[ch];
  const g=LETTER_STROKES[ch], st=g.s.map(ltSample);
  let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;
  st.forEach(s=>s.pts.forEach(([x,y])=>{ x0=Math.min(x0,x); y0=Math.min(y0,y); x1=Math.max(x1,x); y1=Math.max(y1,y); }));
  // касательная в каждой точке прописи — для проверки «идёт вдоль штриха»; у точек Ё её нет
  const tg=[].concat(...st.map(s=>s.pts.map((p,i)=>{ if(s.dot) return null; const a=s.pts[Math.max(0,i-1)], b=s.pts[Math.min(s.pts.length-1,i+1)], d=Math.hypot(b[0]-a[0],b[1]-a[1])||1; return [(b[0]-a[0])/d,(b[1]-a[1])/d]; })));
  return LT_GLYPH[ch]={ch,w:g.w,st,box:[x0,y0,x1,y1],len:st.reduce((a,s)=>a+s.len,0),all:[].concat(...st.map(s=>s.pts)),tg};
}
/* линия пальца → точки через каждые 2 единицы прописи */
function ltResample(line,step){
  if(line.length<2) return line.slice();
  const out=[line[0]]; let need=step;
  for(let i=1;i<line.length;i++){
    const [ax,ay]=line[i-1],[bx,by]=line[i], d=Math.hypot(bx-ax,by-ay);
    let t=need;
    while(t<=d){ out.push([ax+(bx-ax)*t/d,ay+(by-ay)*t/d]); t+=step; }
    need=t-d;
  }
  return out;
}
const ltLen=ink=>ink.reduce((a,l)=>{ for(let i=1;i<l.length;i++) a+=Math.hypot(l[i][0]-l[i-1][0],l[i][1]-l[i-1][1]); return a; },0);
/* порядок: у каждого штриха прописи — номер линии пальца, которая прошла его первой (медиана по точкам).
   Большой допуск: при 1–2 штрихах порядок не проверяем вовсе, дальше прощаем треть перестановок. */
function ltOrderOk(first){
  const f=first.filter(x=>x>=0); let pairs=0,inv=0;
  for(let i=0;i<f.length;i++) for(let j=i+1;j<f.length;j++){ pairs++; if(f[i]>f[j]) inv++; }
  return {ok:pairs<3||inv<=Math.floor(pairs/3),inv,pairs};
}
/* похожесть 0…1 — она же число «N из 100» рядом с буквой:
   пройдено прописи × лежит рядом с прописью × идёт вдоль штриха × не длиннее нужного.
   «Вдоль» — направление линии пальца против направления штриха в ближайшей точке: каракуля зигзагом
   по полосе контура лежит рядом, но идёт поперёк, и это её выдаёт. «Длина» — каракуля длиннее буквы. */
function ltScoreRaw(G,ink){
  const R=LT.R, R2=LT.R2, RR=R*R, RR2=R2*R2;
  const all=[];
  ink.forEach((l,k)=>{ const r=ltResample(l,2); r.forEach((p,i)=>{ const a=r[Math.max(0,i-1)], b=r[Math.min(r.length-1,i+1)], dx=b[0]-a[0], dy=b[1]-a[1], d=Math.hypot(dx,dy); all.push([p[0],p[1],k,d?dx/d:0,d?dy/d:0,d>0]); }); });
  const per=[], first=[]; let cov=0,tot=0;
  if(!all.length) return {cover:0,per:G.st.map(()=>0),prec:0,along:0,lenRatio:0,score:0,order:{ok:true,inv:0,pairs:0},inkLen:0};
  G.st.forEach(s=>{
    if(s.dot){   // точка Ё: хватит касания рядом
      const [px,py]=s.pts[0]; const q=all.find(q=>(q[0]-px)**2+(q[1]-py)**2<=RR*1.7);
      per.push(q?1:0); first.push(q?q[2]:-1); cov+=q?6:0; tot+=6; return;
    }
    let c=0; const ks=[];
    s.pts.forEach(([px,py])=>{ for(const q of all){ if((q[0]-px)**2+(q[1]-py)**2<=RR){ c++; ks.push(q[2]); break; } } });
    ks.sort((a,b)=>a-b);
    per.push(c/s.pts.length); first.push(ks.length?ks[ks.length>>1]:-1); cov+=c; tot+=s.pts.length;
  });
  // точность и «вдоль»: по ближайшей точке прописи. Касание-точка в стороне (ткнул мимо) не считается
  const gs=ink.map(()=>0), ns=ink.map(()=>0), al=ink.map(()=>0), an=ink.map(()=>0);
  all.forEach(([x,y,k,ux,uy,hasDir])=>{
    ns[k]++; let bd=1e9,bi=0;
    for(let i=0;i<G.all.length;i++){ const p=G.all[i], d=(p[0]-x)**2+(p[1]-y)**2; if(d<bd){ bd=d; bi=i; } }
    if(bd>RR2) return;
    gs[k]++;
    const t=G.tg[bi]; if(hasDir&&t){ an[k]++; al[k]+=Math.abs(ux*t[0]+uy*t[1]); }
  });
  let good=0,n=0,A=0,AN=0;
  ink.forEach((l,k)=>{ if(ns[k]<=3&&!gs[k]) return; good+=gs[k]; n+=ns[k]; A+=al[k]; AN+=an[k]; });
  const prec=n?good/n:0, along=AN?A/AN:1, lenRatio=n*2/G.len, cover=cov/tot;
  const score=cover*prec*along*(lenRatio>LT_PASS.len?LT_PASS.len/lenRatio:1);
  return {cover,per,prec,along,lenRatio,score,order:ltOrderOk(first),inkLen:ltLen(ink)};
}
const ltStars=sc=>Math.min(...sc.per)<LT_PASS.strokeMin?1:1+LT_STARS.filter(t=>sc.score>=t).length;
const ltPass=sc=>ltStars(sc)>=2;
/* fit=true — ещё и подогнать рамку рисунка к рамке буквы (буква без контура: сдвиг, другой размер) */
function scoreInk(G,ink,fit){
  const raw=ltScoreRaw(G,ink); raw.fit=false;
  if(!fit) return Object.assign(raw,{pass:ltPass(raw),stars:ltStars(raw)});
  let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;
  ink.forEach(l=>l.forEach(([x,y])=>{ x0=Math.min(x0,x); y0=Math.min(y0,y); x1=Math.max(x1,x); y1=Math.max(y1,y); }));
  const [gx0,gy0,gx1,gy1]=G.box, gw=gx1-gx0, gh=gy1-gy0, iw=x1-x0, ih=y1-y0;
  let best=raw;
  if(ih>=gh*.35){
    // масштаб по высоте; по ширине — не больше чем на четверть иначе, чтобы не «растянуть» чужую букву в свою
    const sy=Math.max(.4,Math.min(2.5,gh/Math.max(ih,1)));
    const sx=iw<gw*.15?sy:Math.max(sy*.75,Math.min(sy*1.33,gw/Math.max(iw,1)));
    const cx=(x0+x1)/2, cy=(y0+y1)/2, gcx=(gx0+gx1)/2, gcy=(gy0+gy1)/2;
    const moved=ink.map(l=>l.map(([x,y])=>[gcx+(x-cx)*sx,gcy+(y-cy)*sy]));
    const f=ltScoreRaw(G,moved); f.fit=true;
    if(f.score>raw.score) best=f;
  }
  return Object.assign(best,{pass:ltPass(best),stars:ltStars(best)});
}

/* ---------- этап «Нарисуй букву» ---------- */
const lettersDone=new Set(JSON.parse(localStorage.getItem('savva-letters-done')||'[]'));
const lettersStars=JSON.parse(localStorage.getItem('savva-letters-stars')||'{}');   // лучшие звёзды на букву
const markLetter=(ch,stars)=>{ lettersDone.add(ch); lettersStars[ch]=Math.max(lettersStars[ch]||0,stars||0);
  try{ localStorage.setItem('savva-letters-done',JSON.stringify([...lettersDone])); localStorage.setItem('savva-letters-stars',JSON.stringify(lettersStars)); }catch(_){} };
const colorLow=n=>n.toLowerCase();
const firstLetter=vid=>VEH[vid].name[0].toUpperCase();
// жёлтый не загадываем: на белой бумаге его линию плохо видно
const LT_COLORS=()=>COLORS.filter(c=>c[1]!=='Жёлтый');

function startLetter(vid,ch,mode){
  const my=++runId; mode=mode||'car';
  ch=ch||firstLetter(vid);
  if(mode==='car') setStep('letter',vid); else setStep('alpha');
  const G=ltGlyph(ch), S=LT.S, ox=LT.CX-(G.box[0]+G.box[2])/2*S, oy=LT.TOP;
  const tr=(x,y)=>[ox+x*S,oy+y*S];
  stage.innerHTML=`<svg id="sv" viewBox="0 0 1000 660" preserveAspectRatio="xMidYMid meet">
    <rect class="lt-paper" x="${LT.CX-300}" y="26" width="600" height="600" rx="40"/>
    ${mode==='car'?`<g id="mini" class="veh" transform="translate(105 110) scale(.26) translate(-510 -300)">${vehMarkup(vid)}</g>`:''}
    <g id="lt" transform="translate(${ox.toFixed(1)} ${oy}) scale(${S})">
      <rect class="lt-box" x="${(G.box[0]-12).toFixed(1)}" y="${Math.min(-8,G.box[1]-8).toFixed(1)}" width="${(G.box[2]-G.box[0]+24).toFixed(1)}" height="${(Math.max(108,G.box[3]+8)-Math.min(-8,G.box[1]-8)).toFixed(1)}" rx="6" style="display:none"/>
      <g id="ltGuide">${G.st.map(s=>`<path class="lt-guide" d="${s.d}"/>`).join('')}</g>
      <g id="ltHint"></g><g id="ltInk"></g>
    </g>
    <g id="ltScore" class="lt-score" style="opacity:0">${[0,1,2,3,4].map(i=>`<text x="900" y="${466-i*86}">★</text>`).join('')}</g>
    <g id="fx"></g></svg>
    <button class="lt-erase" aria-label="Стереть" style="display:none">🧽</button>`;
  if(mode==='car') applyPaint($('#mini'),vid,'show');
  const svg=$('#sv'), lt=$('#lt'), guide=$('#ltGuide'), hintG=$('#ltHint'), inkG=$('#ltInk'), box=lt.querySelector('.lt-box');
  const scoreG=$('#ltScore'), eraseBtn=stage.querySelector('.lt-erase');
  const target=pick(LT_COLORS()), tName=colorLow(target[1]);
  const st={phase:'color',ch,mode,target:target[0],ink:[],done:new Set(),fails:0,wrong:0,last:performance.now(),color:target[0],judged:0};
  window.__letter={st,G,S,ox,oy};

  /* палитра: сначала найти названный цвет, потом можно менять цвет как в раскраске */
  const pal=$('#palette'); pal.classList.add('on');
  pal.innerHTML=COLORS.map(([c,n])=>`<button class="sw" style="background:${c}" data-c="${c}" data-n="${n}"></button>`).join('');
  const sws=[...pal.querySelectorAll('.sw')];
  const askColor=()=>say(`Возьми ${tName} цвет!`);
  sws.forEach(b=>b.addEventListener('click',()=>{
    if(my!==runId) return;
    st.last=performance.now();
    if(st.phase==='color'){
      if(b.dataset.c!==st.target){
        b.classList.remove('shake'); void b.offsetWidth; b.classList.add('shake'); SFX.miss();
        if(++st.wrong>=2) sws.find(x=>x.dataset.c===st.target).classList.add('hint');
        say([`Нет, это ${colorLow(b.dataset.n)}!`,`Найди ${tName}!`]);
        return;
      }
      sws.forEach(x=>x.classList.toggle('sel',x===b)); b.classList.remove('hint'); SFX.color();
      st.phase='trace'; st.color=st.target;
      eraseBtn.style.display='';
      say(['Правильно!','Обведи букву пальцем!']);
      return;
    }
    st.color=b.dataset.c; sws.forEach(x=>x.classList.toggle('sel',x===b)); SFX.color(); say(b.dataset.n);
  }));

  /* звёзды снизу вверх: сколько набрал — столько жёлтых; прячутся, когда ребёнок снова рисует */
  const showScore=sc=>{ scoreG.querySelectorAll('text').forEach((t,i)=>t.setAttribute('class',i<sc.stars?'on':'')); scoreG.style.opacity=1; };
  const hideScore=()=>{ scoreG.style.opacity=0; };
  eraseBtn.addEventListener('click',()=>{ if(my!==runId||(st.phase!=='trace'&&st.phase!=='free')) return; tone(300,.15,'sine',.15,180); clearInk(); st.done.clear(); hideScore(); eraseBtn.classList.remove('hint'); st.failedAt=-1; st.last=performance.now(); });

  /* рисование пальцем: каждое касание — своя линия выбранным цветом */
  let cur=null, pid=null;
  const toLt=e=>{ const p=toSvg(svg,e); return [(p.x-ox)/S,(p.y-oy)/S]; };
  svg.addEventListener('pointerdown',e=>{
    if(my!==runId||pid!==null) return;
    e.preventDefault(); st.last=performance.now();
    if(st.phase==='color'){ sws.find(x=>x.dataset.c===st.target).classList.add('hint'); askColor(); return; }
    if(st.phase!=='trace'&&st.phase!=='free') return;
    pid=e.pointerId; try{ svg.setPointerCapture(pid); }catch(_){}
    if(st.judged){ st.judged=0; hideScore(); }
    const p=toLt(e); cur={pts:[p],el:svgEl('polyline',{class:'lt-ink',stroke:st.color,points:`${p[0].toFixed(1)},${p[1].toFixed(1)}`},inkG)};
    st.ink.push(cur.pts);
  });
  svg.addEventListener('pointermove',e=>{
    if(!cur||e.pointerId!==pid) return;
    const p=toLt(e), l=cur.pts[cur.pts.length-1];
    if(Math.hypot(p[0]-l[0],p[1]-l[1])<1.2) return;
    cur.pts.push(p); cur.el.setAttribute('points',cur.el.getAttribute('points')+` ${p[0].toFixed(1)},${p[1].toFixed(1)}`);
    st.last=performance.now();
  });
  const up=e=>{
    if(!cur||e.pointerId!==pid) return;
    if(cur.pts.length===1){ const p=cur.pts[0]; cur.pts.push([p[0]+.5,p[1]]); cur.el.setAttribute('points',cur.el.getAttribute('points')+` ${(p[0]+.5).toFixed(1)},${p[1].toFixed(1)}`); }
    cur=null; pid=null; st.last=performance.now();
    judge();
  };
  svg.addEventListener('pointerup',up); svg.addEventListener('pointercancel',up);

  const strokeEnd=j=>{ const s=G.st[j], p=s.pts[s.pts.length-1]; return tr(p[0],p[1]); };
  const clearInk=()=>{ st.ink=[]; inkG.innerHTML=''; };
  // после каждой линии: 2+ звезды — засчитано, дальше; иначе ждём, пока ребёнок остановится (цикл бездействия)
  function judge(){
    if(st.phase!=='trace'&&st.phase!=='free') return;
    const sc=scoreInk(G,st.ink,st.phase==='free'); st.lastScore=sc;
    if(st.phase==='trace') sc.per.forEach((v,j)=>{ if(v>=LT_STROKE_DONE&&!st.done.has(j)){ st.done.add(j); const [x,y]=strokeEnd(j); sparkle(x,y,st.color); tone(620+st.done.size*90,.12,'triangle',.18); } });
    if(sc.pass){ showScore(sc); eraseBtn.classList.remove('hint'); return st.phase==='trace'?traced():win(); }
    if(sc.inkLen>G.len*3.2&&st.failedAt!==st.ink.length) fail(sc,'Давай ещё раз!');
  }
  /* одна звезда: показать, сказать, губка прыгает — стирает сам ребёнок (Pavel 08.12).
     Без контура после двух неудач возвращается бледный контур. */
  async function fail(sc,line){
    st.fails++; st.judged=1; st.failedAt=st.ink.length; showScore(sc); SFX.miss(); eraseBtn.classList.add('hint');
    if(st.phase==='free'&&st.fails>=2){ guide.style.display=''; guide.querySelectorAll('path').forEach(p=>p.setAttribute('class','lt-ghost')); }
    await say(line);
    st.last=performance.now();
  }
  async function traced(){
    st.phase='wait'; st.fails=0; st.failedAt=-1;
    SFX.win(); const [x,y]=tr((G.box[0]+G.box[2])/2,50); sparkle(x,y,st.color);
    await say(['Получилось!','А теперь сам!']);
    if(my!==runId) return;
    clearInk(); st.done.clear(); hideScore();
    await tween(500,t=>guide.setAttribute('opacity',(1-t).toFixed(2)));
    if(my!==runId) return;
    guide.style.display='none'; guide.removeAttribute('opacity'); box.style.display='';
    st.phase='free'; st.last=performance.now();
    svgEl('circle',{class:'lt-start',cx:G.st[0].pts[0][0],cy:G.st[0].pts[0][1],r:7},hintG);
  }
  async function win(){
    st.phase='done'; markLetter(ch,st.lastScore&&st.lastScore.stars); hintG.innerHTML=''; eraseBtn.style.display='none';
    SFX.win(); confetti();
    await say(['Молодец, Савва!','Это буква',snd(ch)]);
    await wait(500); if(my!==runId) return;
    $('#palette').classList.remove('on');
    mode==='car'?goNext(vid,'letter'):showAlphabet(ch);
  }

  /* бездействие: ребёнок остановился — оценить рисунок; долго не рисует — напомнить голосом */
  (async()=>{
    while(my===runId&&st.phase!=='done'){
      await wait(500);
      if(my!==runId||cur) continue;
      const idle=performance.now()-st.last;
      if(st.phase==='color'&&idle>12000){ st.last=performance.now(); askColor(); }
      // оцениваем один раз на рисунок: пока ребёнок не добавил линию или не стёр, не повторяем
      if((st.phase==='trace'||st.phase==='free')&&st.ink.length&&st.failedAt!==st.ink.length&&idle>2600){
        const sc=st.lastScore||scoreInk(G,st.ink,st.phase==='free');
        if(!sc.pass&&sc.inkLen>=G.len*.5) fail(sc,'Почти! Попробуй ещё раз!');
        else st.last=performance.now();
      }
      if(st.phase==='trace'&&!st.ink.length&&idle>10000){ st.last=performance.now(); say('Обведи букву пальцем!'); }
      if(st.phase==='free'&&!st.ink.length&&idle>12000){ st.last=performance.now(); say('А теперь сам!'); }
    }
  })();
  say(['Это буква',snd(ch),`Возьми ${tName} цвет!`]);
}

/* ---------- режим «Весь алфавит» ---------- */
function showAlphabet(last){
  const my=++runId; setStep('alpha');
  const i0=last?ALPHABET.indexOf(last)+1:0;
  const next=ALPHABET.slice(i0).concat(ALPHABET.slice(0,i0)).find(c=>!lettersDone.has(c))||null;
  stage.innerHTML=`<div class="abc"><h1>Выбери букву!</h1><div class="abc-grid">${ALPHABET.map(c=>`<button class="abc-k${lettersDone.has(c)?' done':''}${c===next?' hint':''}" data-ch="${c}">${c}${lettersStars[c]?`<s>${'★'.repeat(lettersStars[c])}</s>`:lettersDone.has(c)?'<i>⭐</i>':''}</button>`).join('')}</div></div>`;
  stage.querySelectorAll('.abc-k').forEach(b=>b.addEventListener('click',()=>{ if(my!==runId) return; SFX.pick(); startLetter(null,b.dataset.ch,'alpha'); }));
  say('Выбери букву!');
}

/* фразы этапа — в общий каталог озвучки (phraseCatalog) */
function letterPhrases(add){
  const CH='[cheerfully]', EX='[excited]', PL='[playfully]', WARM='[warmly, with a smile]';
  add('Это буква',CH);
  LT_COLORS().forEach(([,n])=>add(`Возьми ${colorLow(n)} цвет!`,CH));
  COLORS.forEach(([,n])=>add(`Нет, это ${colorLow(n)}!`,PL));
  LT_COLORS().forEach(([,n])=>add(`Найди ${colorLow(n)}!`,CH));
  add('Обведи букву пальцем!',CH);
  add('Получилось!',EX);
  add('А теперь сам!',EX);
  add('Почти! Попробуй ещё раз!',WARM);
  add('Давай ещё раз!',PL);
  add('Выбери букву!',CH);
  ALPHABET.forEach(ch=>add(snd(ch),null,'@letter'));
}
