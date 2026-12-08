'use strict';
/* ---------- Город сверху: общий движок для режимов-«залипалок» ----------
   Такси (city-taxi.js), потом пожарная, скорая, автобус, стройка — каждый режим своим файлом.
   Берёт общие функции из index.html: say, SFX, tone, svgEl, toSvg, sparkle, runId, stage, setStep, paintState, VEH.
   Карта — клетки 60×60: дороги сеткой, между ними 8 кварталов. Машина ездит только по дорожным клеткам,
   путь ищется по клеткам с небольшим штрафом за поворот, чтобы не петлять лесенкой.
   Управление (T-999): 'touch' — ткнул в дорогу, едет сам (автобус); 'joystick' — стрелки экрана и кнопка действия
   (такси, пожарная, стройка). Карта — параметр cityCreate({map}), по умолчанию город CITY_MAP; своя карта у режима —
   свой объект {cols,rows,vr,hr,blocks} (стройка с песчаными дорогами — T-996). */
const CT=60;
let CC, CR, CVR, CHR, CBLOCKS;   // текущая карта — ставит cityUseMap()
const cIsRoad=(c,r)=>c>=0&&r>=0&&c<CC&&r<CR&&(CVR.includes(c)||CHR.includes(r));
const cCenter=t=>[t[0]*CT+CT/2,t[1]*CT+CT/2];
const cSame=(a,b)=>!!a&&!!b&&a[0]===b[0]&&a[1]===b[1];
const INK='#2b2633';

(function(){
  const css=`
.city .cb path,.city .cb rect,.city .cb circle,.city .cb ellipse{stroke:${INK};stroke-width:4;stroke-linejoin:round}
.city .cb .nb{stroke:none}
.city .rf{fill:none;stroke:rgba(0,0,0,.25);stroke-width:4;stroke-linecap:round}
.cring{transform-box:fill-box;transform-origin:50% 50%;animation:cring 1s ease-in-out infinite}
@keyframes cring{0%,100%{transform:scale(.8);opacity:1}50%{transform:scale(1.25);opacity:.4}}
.cmark.big .cring{animation-duration:.45s}
.cmark.big .hint{animation-duration:.5s}
.cpath{fill:none;stroke:#fff;stroke-width:9;stroke-linecap:round;stroke-linejoin:round;stroke-dasharray:1 17;opacity:.9}
.chint{fill:none;stroke:#FB8C00;stroke-width:12;stroke-linecap:round;stroke-linejoin:round;stroke-dasharray:1 20;animation:blinkHL .4s ease-in-out infinite alternate}
.ctap{fill:none;stroke:#fff;stroke-width:6}
.coinbox{height:60px;padding:0 24px 0 12px;border-radius:30px;background:#fff;box-shadow:0 5px 0 rgba(0,0,0,.12);display:flex;align-items:center;gap:10px;font-size:36px;font-weight:900;color:${INK}}
.coinbox svg,.coinfly svg{width:44px;height:44px;display:block}
.coinbox.bump{animation:cbump .45s}
@keyframes cbump{0%,100%{transform:scale(1)}40%{transform:scale(1.25)}}
.coinfly{position:fixed;left:0;top:0;z-index:5;pointer-events:none;transition:transform .8s cubic-bezier(.45,-0.35,.6,1)}
.card.citycard{grid-column:span 2}
.citymini{width:100%;height:138px;overflow:hidden;border-radius:22px}
.citymini svg{width:100%;height:100%;display:block}
.next.citybtn{position:static;width:220px;height:130px;border-radius:32px;background:#fff;border:6px solid #FB8C00;padding:0;overflow:hidden;box-shadow:0 7px 0 #c56a00}
/* джойстик: шапки нет, 🏠 и 🔊 столбиком слева, снизу стрелки, монетки и кнопка действия (T-999) */
#app.cityjoy #bar{position:absolute;left:0;top:0;z-index:4;width:100px;height:auto;flex-direction:column;justify-content:flex-start;gap:18px;padding:18px}
#app.cityjoy #steps{display:none}
#stage>svg.joymap{left:100px;top:8px;width:calc(100% - 108px);height:calc(100% - 234px)}
.cpad{position:absolute;left:28px;bottom:16px;display:grid;grid-template-columns:100px 100px 100px;grid-template-rows:100px 100px;gap:10px;touch-action:none}
.cpad button{width:100px;height:100px;border-radius:28px;border:none;background:#fff;box-shadow:0 7px 0 rgba(0,0,0,.15);padding:0;display:flex;align-items:center;justify-content:center;touch-action:none}
.cpad button svg{width:62px;height:62px;display:block;pointer-events:none}
.cpad button.down{background:#FFB74D;transform:translateY(5px);box-shadow:0 2px 0 rgba(0,0,0,.15)}
.coinbox.joycoins{position:absolute;left:calc((348px + 100% - 190px) / 2);bottom:83px;transform:translateX(-50%)}
.coinbox.joycoins.bump{animation:cbumpX .45s}
@keyframes cbumpX{0%,100%{transform:translateX(-50%) scale(1)}40%{transform:translateX(-50%) scale(1.25)}}
.cact{position:absolute;right:40px;bottom:36px;width:150px;height:150px;border-radius:50%;border:none;padding:0;font-size:78px;line-height:1;display:flex;align-items:center;justify-content:center;touch-action:none}
.cact.off{background:#d6d2cc;box-shadow:0 7px 0 #b3aea6}
.cact.off span{opacity:.35;filter:grayscale(1)}
.cact.on{background:#FB8C00;box-shadow:0 7px 0 #c56a00;animation:pulseO 1s ease-in-out infinite}`;
  const s=document.createElement('style'); s.textContent=css; document.head.appendChild(s);
})();
const COIN_SVG=`<svg viewBox="0 0 44 44"><circle cx="22" cy="22" r="19" fill="#FFC93C" stroke="${INK}" stroke-width="4"/><circle cx="22" cy="22" r="11" fill="none" stroke="#E0A000" stroke-width="4"/></svg>`;

/* ---------- кварталы ----------
   Квартал 180×240, координаты внутри квартала. place — куда можно везти; дверь — ближайшая к зданию дорога. */
function cHouse(x,y,w,h,roof){
  const m=Math.min(w,h)/2;
  const ridge=h>=w?[[x+w/2,y+m],[x+w/2,y+h-m]]:[[x+m,y+h/2],[x+w-m,y+h/2]];
  const [a,b]=ridge;
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="4" fill="${roof}"/>`+
    `<path class="rf" d="M${x} ${y} L${a[0]} ${a[1]} L${x+w} ${y} M${x} ${y+h} L${b[0]} ${b[1]} L${x+w} ${y+h} M${a[0]} ${a[1]} L${b[0]} ${b[1]}"/>`+
    `<rect x="${x+w-20}" y="${y+12}" width="11" height="15" rx="2" fill="#8D6E63"/>`;
}
const cTree=(x,y,r)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="#43A047"/><circle class="nb" cx="${x-r*.25}" cy="${y-r*.25}" r="${r*.5}" fill="#66BB6A"/>`;
const cEmoji=(x,y,e,s)=>`<text x="${x}" y="${y}" text-anchor="middle" dominant-baseline="central" font-size="${s||44}">${e}</text>`;
const CITY_BLOCKS=[
  {b:[0,0],items:[cHouse(22,22,62,84,'#E53935'),cHouse(96,22,62,84,'#1E88E5'),cHouse(22,134,62,84,'#FB8C00'),cHouse(96,134,62,84,'#8E44AD')],
    places:[{k:'home',c:[53,64]},{k:'home',c:[127,64]},{k:'home',c:[53,176]},{k:'home',c:[127,176]}]},
  {b:[1,0],items:[`<ellipse cx="90" cy="128" rx="54" ry="40" fill="#4FC3F7"/><ellipse class="nb" cx="72" cy="116" rx="16" ry="7" fill="#B3E5FC"/>`,
      cTree(40,44,24),cTree(140,42,22),cTree(92,30,15),cTree(34,204,20),cTree(148,198,25),cTree(92,214,14)],
    places:[{k:'park',c:[90,120]}]},
  {b:[2,0],items:[`<rect x="20" y="26" width="140" height="112" rx="6" fill="#CFD8DC"/><rect x="36" y="40" width="30" height="20" rx="3" fill="#90A4AE"/><rect x="118" y="40" width="26" height="20" rx="3" fill="#90A4AE"/>`,
      [0,1,2,3,4,5,6].map(i=>`<rect class="nb" x="${20+i*20}" y="132" width="20" height="18" fill="${i%2?'#fff':'#E53935'}"/>`).join('')+`<rect x="20" y="132" width="140" height="18" rx="3" fill="none"/>`,
      cEmoji(90,92,'🛒',46),
      `<rect x="20" y="168" width="140" height="54" rx="6" fill="#B0B7BF"/><path class="nb" d="M55 172 V218 M90 172 V218 M125 172 V218" stroke="#fff" stroke-width="4"/>`],
    places:[{k:'shop',c:[90,82]}]},
  {b:[3,0],items:[cHouse(20,22,140,100,'#FB8C00'),cEmoji(90,72,'🎒',44),
      `<rect x="24" y="140" width="132" height="82" rx="6" fill="#7CB342"/><path class="nb" d="M90 144 V218" stroke="#fff" stroke-width="4"/><circle class="nb" cx="90" cy="181" r="16" fill="none" stroke="#fff" stroke-width="4"/>`,cEmoji(124,170,'⚽',26)],
    places:[{k:'school',c:[90,72]}]},
  {b:[0,1],items:[`<rect x="20" y="24" width="140" height="124" rx="6" fill="#FAFAFA"/><path fill="#E53935" d="M78 50 H102 V74 H126 V98 H102 V122 H78 V98 H54 V74 H78 Z"/>`,
      cTree(40,190,22),cTree(140,192,24),cTree(90,206,15)],
    places:[{k:'hospital',c:[90,86]}]},
  {b:[1,1],items:[cHouse(22,22,62,84,'#43A047'),cHouse(96,22,62,84,'#E53935'),cHouse(22,134,62,84,'#1E88E5'),cTree(128,178,28)],
    places:[{k:'home',c:[53,64]},{k:'home',c:[127,64]},{k:'home',c:[53,176]}]},
  {b:[2,1],items:[`<rect x="22" y="24" width="136" height="86" rx="10" fill="#F3D58A"/>`,
      `<rect x="36" y="36" width="26" height="60" rx="5" fill="#E53935"/><path class="nb" d="M42 44 H56 M42 54 H56 M42 64 H56" stroke="#fff" stroke-width="3"/>`,
      `<circle cx="118" cy="66" r="28" fill="#29B6F6"/><path class="nb" d="M118 38 V94 M90 66 H146" stroke="#fff" stroke-width="4"/><circle cx="118" cy="66" r="7" fill="#FDD835"/>`,
      `<rect x="72" y="128" width="54" height="10" rx="4" fill="#8D6E63"/>`,cTree(38,190,22),cTree(142,190,24),cTree(90,212,14)],
    places:[{k:'playground',c:[90,66]}]},
  {b:[3,1],items:[`<rect x="20" y="26" width="140" height="110" rx="6" fill="#E53935"/><rect x="34" y="40" width="112" height="16" rx="5" fill="#C62828"/>`,cEmoji(90,92,'🚒',44),
      `<rect x="20" y="152" width="140" height="66" rx="6" fill="#CFD8DC"/><path class="nb" d="M66 156 V214 M114 156 V214" stroke="#fff" stroke-width="4"/>`],
    places:[{k:'fire',c:[90,80]}]},
  // пятый ряд кварталов (T-999): карта во всю ширину экрана при пульте снизу
  {b:[4,0],items:[cHouse(22,22,62,84,'#FDD835'),cHouse(96,22,62,84,'#43A047'),cHouse(22,134,62,84,'#E53935'),cHouse(96,134,62,84,'#1E88E5')],
    places:[{k:'home',c:[53,64]},{k:'home',c:[127,64]},{k:'home',c:[53,176]},{k:'home',c:[127,176]}]},
  {b:[4,1],items:[`<ellipse cx="90" cy="112" rx="50" ry="36" fill="#4FC3F7"/><ellipse class="nb" cx="74" cy="100" rx="15" ry="6" fill="#B3E5FC"/>`,
      cTree(38,40,22),cTree(142,44,25),cTree(90,28,14),cTree(40,196,25),cTree(140,200,21),cTree(90,212,15),cTree(146,124,14)],
    places:[{k:'park',c:[90,112]}]}
];
const CITY_MAP={cols:21,rows:11,vr:[0,4,8,12,16,20],hr:[0,5,10],blocks:CITY_BLOCKS};
function cityUseMap(m){ CC=m.cols; CR=m.rows; CVR=m.vr; CHR=m.hr; CBLOCKS=m.blocks; }
cityUseMap(CITY_MAP);
/* режимы города по машинам: заполняют файлы режимов (city-taxi.js → CITY_MODES.taxi) */
const CITY_MODES={};
/* кусок карты с такси — картинка для карточки «Город» в меню и кнопки в финале */
const cityMiniSvg=()=>`<svg viewBox="240 0 540 300" preserveAspectRatio="xMidYMid slice"><g class="city">${cityMapMarkup()}</g><g class="veh" transform="translate(510 170) scale(1.3)">${TOPCAR.taxi()}</g></svg>`;
const blockOrigin=b=>[(CVR[b[0]]+1)*CT,(CHR[b[1]]+1)*CT];

function cityMapMarkup(){
  const MW=CC*CT, MH=CR*CT;
  let h=`<rect width="${MW}" height="${MH}" fill="#8E969F"/>`;
  CHR.forEach(r=>h+=`<path d="M0 ${r*CT+CT/2} H${MW}" stroke="#fff" stroke-width="5" stroke-dasharray="30 26"/>`);
  CVR.forEach(c=>h+=`<path d="M${c*CT+CT/2} 0 V${MH}" stroke="#fff" stroke-width="5" stroke-dasharray="30 26"/>`);
  CVR.forEach(c=>CHR.forEach(r=>h+=`<rect x="${c*CT}" y="${r*CT}" width="${CT}" height="${CT}" fill="#8E969F"/>`));
  CBLOCKS.forEach(B=>{
    const [x0,y0]=blockOrigin(B.b);
    h+=`<g transform="translate(${x0} ${y0})"><rect width="180" height="240" rx="6" fill="#E9E3D3"/><rect x="8" y="8" width="164" height="224" rx="10" fill="#A5D46A"/><g class="cb">${B.items.join('')}</g></g>`;
  });
  return h;
}

/* ---------- путь по дорогам ---------- */
const DIRS=[[1,0],[-1,0],[0,1],[0,-1]];
function cityRoute(from,to){
  if(!cIsRoad(...from)||!cIsRoad(...to)) return null;
  if(cSame(from,to)) return [from];
  // Дейкстра по (клетка, направление): шаг стоит 1, поворот ещё 0.3
  const key=(c,r,d)=>(r*CC+c)*5+d, dist=new Map(), prev=new Map(), open=[];
  const push=(c,r,d,v,p)=>{ const k=key(c,r,d); if(dist.has(k)&&dist.get(k)<=v) return; dist.set(k,v); prev.set(k,p); open.push([v,c,r,d]); };
  push(from[0],from[1],4,0,null);
  let end=null;
  while(open.length){
    let bi=0; for(let i=1;i<open.length;i++) if(open[i][0]<open[bi][0]) bi=i;
    const [v,c,r,d]=open.splice(bi,1)[0];
    if(v>dist.get(key(c,r,d))) continue;
    if(c===to[0]&&r===to[1]){ end=key(c,r,d); break; }
    DIRS.forEach(([dc,dr],nd)=>{
      const nc=c+dc, nr=r+dr; if(!cIsRoad(nc,nr)) return;
      push(nc,nr,nd,v+1+(d!==4&&d!==nd?.3:0),key(c,r,d));
    });
  }
  if(end==null) return null;
  const path=[]; let k=end;
  while(k!=null){ const cell=Math.floor(k/5); path.unshift([cell%CC,Math.floor(cell/CC)]); k=prev.get(k); }
  return path;
}
const cityRouteLen=(a,b)=>{ const p=cityRoute(a,b); return p?p.length-1:1e9; };

/* ---------- машина сверху ----------
   Нос смотрит вверх. Цвета — из раскраски ребёнка (paintState), как в остальных этапах:
   раскрасил хоть что-то — нераскрашенное белое. */
function topColors(vid,map){
  const st=(typeof paintState!=='undefined'&&paintState[vid])||{}, any=Object.keys(st).length>0, out={};
  for(const k in map) out[k]=st[k]||(any?'#ffffff':map[k]);
  return out;
}
const TOPCAR={
  taxi(){
    const c=topColors('taxi',{'body:b':'#FDD835','roof:r':'#FDD835','sign:s':'#FDD835'});
    let ch=''; for(let i=0;i<4;i++) ch+=`<rect class="nb" x="${-11+i*6}" y="${i%2?2:-3}" width="5" height="5" fill="${INK}"/>`;
    return `<rect class="nb" x="-20" y="-34" width="46" height="76" rx="14" fill="rgba(0,0,0,.2)"/>
      <rect x="-23" y="-38" width="46" height="76" rx="14" fill="${c['body:b']}"/>
      <rect x="-17" y="-26" width="34" height="12" rx="5" fill="${GLASS}"/><rect x="-17" y="22" width="34" height="9" rx="4" fill="${GLASS}"/>
      <rect x="-18" y="-12" width="36" height="32" rx="8" fill="${c['roof:r']}"/>
      <rect x="-12" y="-6" width="24" height="15" rx="3" fill="${c['sign:s']}"/>${ch}
      <circle class="nb" cx="-14" cy="-34" r="5" fill="#ffe36b"/><circle class="nb" cx="14" cy="-34" r="5" fill="#ffe36b"/>`;
  },
  generic(vid){ return `<rect x="-23" y="-38" width="46" height="76" rx="12" fill="#90A4AE"/><rect x="-17" y="-26" width="34" height="12" rx="5" fill="${GLASS}"/>`; }
};

/* ---------- движок ---------- */
const JOY_ARROW={
  up:'<svg viewBox="0 0 62 62"><path d="M31 8 L56 46 H6 Z" fill="#2b2633"/></svg>',
  down:'<svg viewBox="0 0 62 62"><path d="M31 54 L56 16 H6 Z" fill="#2b2633"/></svg>',
  left:'<svg viewBox="0 0 62 62"><path d="M8 31 L46 6 V56 Z" fill="#2b2633"/></svg>',
  right:'<svg viewBox="0 0 62 62"><path d="M54 31 L16 6 V56 Z" fill="#2b2633"/></svg>'
};
/* голос движка: поворот на перекрёстке (только налево/направо — этому учимся) */
const CITY_SAY={left:'Налево!',right:'Направо!'};
function cityPhrases(add){ add(CITY_SAY.left,'[excited]'); add(CITY_SAY.right,'[excited]'); }

function cityCreate(o){
  const my=runId, vid=o.vid, joy=o.control==='joystick';
  cityUseMap(o.map||CITY_MAP);
  const MW=CC*CT, MH=CR*CT;
  stage.innerHTML=`<svg id="sv" class="city${joy?' joymap':''}" viewBox="0 0 ${MW} ${MH}" preserveAspectRatio="xMidYMid meet">
    <g id="cmap">${cityMapMarkup()}</g><g id="croute"></g><g id="cmarks"></g><g id="ccar"><g class="veh">${(TOPCAR[vid]||TOPCAR.generic)(vid)}</g></g>
    <g id="crider"></g><g id="cover"></g><g id="fx"></g></svg>`+
    (joy?`<div class="cpad">`+[['up',2,1],['left',1,2],['down',2,2],['right',3,2]].map(([k,c,r])=>
      `<button data-d="${k}" style="grid-column:${c};grid-row:${r}" aria-label="${k}">${JOY_ARROW[k]}</button>`).join('')+`</div>
      <div class="coinbox joycoins">${COIN_SVG}<b>0</b></div>
      <button class="cact off" aria-label="Действие"><span></span></button>`:'');
  const svg=$('#sv'), carG=$('#ccar'), riderG=$('#crider'), routeG=$('#croute'), marksG=$('#cmarks'), over=$('#cover');
  const app=$('#app'); app.classList.toggle('cityjoy',joy);
  if(joy) $('#steps').innerHTML='';
  else $('#steps').innerHTML=`<div class="coinbox">${COIN_SVG}<b>0</b></div>`;
  // голос можно выключить и играть только со звуками машины (Pavel 08.12); выбор помнится
  let voice=localStorage.getItem('savva-city-voice')!=='off';
  const sb=$('#sayBtn'), showVoice=()=>{ sb.textContent=voice?'🔊':'🔇'; sb.setAttribute('aria-label',voice?'Выключить голос':'Включить голос'); };
  showVoice();
  sayBtnOverride=()=>{ voice=!voice; try{ localStorage.setItem('savva-city-voice',voice?'on':'off'); }catch(_){} showVoice(); SFX.pick(); if(!voice) hush(); };

  // места: дверь — дорога у ближайшего края квартала
  const places=[];
  CBLOCKS.forEach(B=>{
    const [x0,y0]=blockOrigin(B.b);
    (B.places||[]).forEach(p=>{
      const [lx,ly]=p.c, d=[lx,180-lx,ly,240-ly], m=Math.min(...d), side=d.indexOf(m);
      const bc=CVR[B.b[0]]+1, br=CHR[B.b[1]]+1;
      const door=side===0?[bc-1,br+Math.floor(ly/CT)]:side===1?[bc+3,br+Math.floor(ly/CT)]:side===2?[bc+Math.floor(lx/CT),br-1]:[bc+Math.floor(lx/CT),br+4];
      places.push({k:p.k,c:[x0+lx,y0+ly],door});
    });
  });
  // где могут стоять люди: дорога (не перекрёсток) рядом с кварталом; человек — на тротуаре
  const spots=[];
  for(let c=0;c<CC;c++) for(let r=0;r<CR;r++){
    if(!cIsRoad(c,r)||(CVR.includes(c)&&CHR.includes(r))) continue;
    const vert=CVR.includes(c);
    (vert?[[-1,0],[1,0]]:[[0,-1],[0,1]]).forEach(([dc,dr])=>{
      if(cIsRoad(c+dc,r+dr)||c+dc<0||c+dc>=CC||r+dr<0||r+dr>=CR) return;
      const [x,y]=cCenter([c,r]);
      spots.push({road:[c,r],at:[x+dc*(CT/2+24),y+dr*(CT/2+24)]});
    });
  }

  const start=o.start||[8,5];
  // dir — индекс в DIRS (0 вправо, 1 влево, 2 вниз, 3 вверх) или -1; to — клетка, к середине которой едем
  const car={x:cCenter(start)[0],y:cCenter(start)[1],ang:0,v:0,node:start,path:[],target:null,dir:-1,to:null};
  const C={svg,car,places,spots,marks:[],lock:false,idle:performance.now(),control:joy?'joystick':'touch',
    say:lines=>{ if(voice) say(lines); }, voiceOn:()=>voice,
    onArrive:null,onCarTap:null,onTap:null,onPark:null,onAction:null,
    alive:()=>my===runId,
    tileOf:(x,y)=>[Math.floor(x/CT),Math.floor(y/CT)],
    carTile:()=>[Math.floor(car.x/CT),Math.floor(car.y/CT)],
    moving:()=>joy?!!car.to:car.path.length>0};

  const drawCar=()=>{
    carG.setAttribute('transform',`translate(${car.x.toFixed(1)} ${car.y.toFixed(1)}) rotate(${car.ang.toFixed(1)})`);
    riderG.setAttribute('transform',`translate(${car.x.toFixed(1)} ${(car.y-58).toFixed(1)})`);
  };
  const drawRoute=()=>{
    if(!car.path.length){ routeG.innerHTML=''; return; }
    routeG.innerHTML=`<path class="cpath" d="M${car.x.toFixed(1)} ${car.y.toFixed(1)} ${car.path.map(p=>'L'+p[0]+' '+p[1]).join(' ')}"/>`;
  };
  // ближайшая дорога к точке касания; касание метки — едем к ней
  function pickTile(x,y){
    for(const m of C.marks){ const [mx,my2]=m.at||cCenter(m.tile), [rx,ry]=cCenter(m.tile);
      if(Math.hypot(mx-x,my2-y)<52||Math.hypot(rx-x,ry-y)<40) return m.tile; }
    const t=C.tileOf(x,y); if(cIsRoad(...t)) return t;
    let best=null,bd=1e9;
    for(let c=0;c<CC;c++) for(let r=0;r<CR;r++){ if(!cIsRoad(c,r)) continue; const [cx,cy]=cCenter([c,r]), d=Math.hypot(cx-x,cy-y); if(d<bd){bd=d;best=[c,r];} }
    return best;
  }
  // путь от текущего места: через узел позади или впереди — что короче
  C.driveTo=tile=>{
    if(!tile||cSame(tile,car.target)&&car.path.length) return;
    const opts=[car.node].concat(car.path.length?[C.tileOf(...car.path[0])]:[]);
    let best=null;
    opts.forEach(n=>{ const p=cityRoute(n,tile); if(!p) return; const [nx,ny]=cCenter(n); const cost=Math.hypot(nx-car.x,ny-car.y)/CT+p.length-1; if(!best||cost<best.cost) best={cost,p}; });
    if(!best) return;
    const pts=best.p.map(cCenter);
    if(Math.hypot(pts[0][0]-car.x,pts[0][1]-car.y)<1) pts.shift();
    if(!pts.length) return;
    if(!car.path.length) SFX.rumble(.5);
    car.path=pts; car.target=tile; drawRoute();
  };
  C.stop=()=>{ car.path=[]; car.target=null; car.v=0; drawRoute(); };

  /* метка: кольцо на дороге + значок рядом (человек, булавка) */
  C.addMark=m=>{
    const g=svgEl('g',{class:'cmark'},marksG);
    const [rx,ry]=cCenter(m.tile);
    g.innerHTML=`<circle class="cring" cx="${rx}" cy="${ry}" r="24" fill="none" stroke="${m.color||'#43A047'}" stroke-width="8"/>`+
      (m.svg?`<g transform="translate(${m.at[0]} ${m.at[1]})"><g class="hint">${m.svg}</g></g>`:'');
    m.el=g; m.big=on=>g.classList.toggle('big',on); m.remove=()=>{ g.remove(); C.marks=C.marks.filter(x=>x!==m); };
    C.marks.push(m); return m;
  };
  C.setRider=html=>{ riderG.innerHTML=html?`<g class="hint"><circle r="25" fill="#fff" stroke="${INK}" stroke-width="4"/>${html}</g>`:''; drawCar(); };
  /* подсказка: мигающий путь от машины до цели */
  C.hintRoute=tile=>{
    const p=cityRoute(car.node,tile); if(!p) return;
    const el=svgEl('path',{class:'chint',d:'M'+[[car.x,car.y]].concat(p.map(cCenter)).map(q=>q[0].toFixed(0)+' '+q[1].toFixed(0)).join(' L')},over);
    setTimeout(()=>el.remove(),3500);
  };
  /* монетка летит из точки карты в счётчик наверху */
  C.coins=0;
  C.addCoin=(x,y)=>{
    const m=svg.getScreenCTM(), box=$('.coinbox');
    const fly=document.createElement('div'); fly.className='coinfly'; fly.innerHTML=COIN_SVG; document.body.appendChild(fly);
    const sx=m.a*x+m.e-22, sy=m.d*y+m.f-22;
    fly.style.transform=`translate(${sx}px,${sy}px) scale(1.6)`;
    tone(988,.1,'square',.08); tone(1319,.3,'square',.08,null,.1);
    return new Promise(res=>{
      requestAnimationFrame(()=>requestAnimationFrame(()=>{
        const b=box.getBoundingClientRect();
        fly.style.transform=`translate(${b.left+12}px,${b.top+8}px) scale(1)`;
      }));
      setTimeout(()=>{
        fly.remove(); C.coins++;
        if(my===runId){ box.querySelector('b').textContent=C.coins; box.classList.remove('bump'); void box.offsetWidth; box.classList.add('bump'); }
        res(C.coins);
      },820);
    });
  };

  /* касания: ткнул — едем; ведёшь пальцем — машина следует */
  let down=null;
  const tap=(e,first)=>{
    const p=toSvg(svg,e);
    if(first&&Math.hypot(p.x-car.x,p.y-car.y)<44&&C.onCarTap){ C.onCarTap(); return; }
    const t=pickTile(p.x,p.y);
    if(!t||cSame(t,down&&down.t)&&!first) return;
    if(down) down.t=t;
    if(first){ const [cx,cy]=cCenter(t), r=svgEl('circle',{class:'ctap',cx,cy,r:10},over);
      tween(400,k=>{r.setAttribute('r',(10+26*k).toFixed(1)); r.setAttribute('opacity',(1-k).toFixed(2));},t=>t).then(()=>r.remove()); }
    if(C.onTap) C.onTap(t);
    C.driveTo(t);
  };
  svg.addEventListener('pointerdown',e=>{ e.preventDefault(); C.idle=performance.now(); if(C.lock) return;
    if(joy){ const p=toSvg(svg,e); if(Math.hypot(p.x-car.x,p.y-car.y)<44&&C.onCarTap) C.onCarTap(); return; }   // в джойстике карта не ведёт машину
    down={id:e.pointerId,t:null}; try{svg.setPointerCapture(e.pointerId);}catch(_){} tap(e,true); });
  svg.addEventListener('pointermove',e=>{ if(!down||e.pointerId!==down.id||C.lock) return; C.idle=performance.now(); tap(e,false); });
  const up=e=>{ if(down&&e.pointerId===down.id) down=null; };
  svg.addEventListener('pointerup',up); svg.addEventListener('pointercancel',up);

  /* ---------- джойстик: стрелки экрана и кнопка действия ----------
     Держишь стрелку — едет от середины клетки к середине клетки. На середине: есть дорога в сторону стрелки — туда;
     нет, но машина уже ехала — едет прямо до ближайшего перекрёстка, где можно повернуть (нажал поворот заранее —
     ловить момент не надо). Обратная стрелка разворачивает сразу. Отпустил — встаёт на середине клетки.
     Доехала до метки — встаёт сама и ждёт: кнопка действия прыгает, стрелки снова работают после нового нажатия. */
  const J={held:-1,parked:false,lastTurnSay:0,lastBump:0,actMark:null};
  C.joy=J;
  const DKEY={right:0,left:1,down:2,up:3}, opp=d=>d^1;
  const canGo=(t,d)=>d>=0&&cIsRoad(t[0]+DIRS[d][0],t[1]+DIRS[d][1]);
  const markAt=t=>C.marks.find(m=>cSame(m.tile,t))||null;
  let pad=null, act=null;
  const press=d=>{ J.held=d; J.parked=false; C.idle=performance.now();
    if(!car.to&&!C.lock&&!canGo(car.node,d)) bump(); };
  const release=d=>{ if(J.held===d) J.held=-1; };
  function bump(){ const n=performance.now(); if(n-J.lastBump<600) return; J.lastBump=n; tone(160,.12,'square',.06,120); }
  function turnSay(d){   // «Налево!» / «Направо!» — только при настоящем повороте, не чаще раза в 4 с
    const n=performance.now(); if(n-J.lastTurnSay<4000) return; J.lastTurnSay=n;
    C.say(d===1?CITY_SAY.left:CITY_SAY.right);
  }
  if(joy){
    pad=stage.querySelector('.cpad'); act=stage.querySelector('.cact');
    pad.querySelectorAll('button').forEach(b=>{
      const d=DKEY[b.dataset.d];
      b.addEventListener('pointerdown',e=>{ e.preventDefault(); try{b.setPointerCapture(e.pointerId);}catch(_){} b.classList.add('down'); press(d); });
      const off=()=>{ b.classList.remove('down'); release(d); };
      b.addEventListener('pointerup',off); b.addEventListener('pointercancel',off); b.addEventListener('lostpointercapture',off);
    });
    act.addEventListener('pointerdown',e=>{ e.preventDefault(); C.idle=performance.now(); C.action(); });
    // клавиатура — для проверки на компьютере: стрелки и пробел
    const KEYS={ArrowRight:0,ArrowLeft:1,ArrowDown:2,ArrowUp:3};
    const kd=e=>{ if(my!==runId) return off(); if(e.key in KEYS){ e.preventDefault(); if(!e.repeat) press(KEYS[e.key]); } else if(e.key===' '||e.key==='Enter'){ e.preventDefault(); C.action(); } };
    const ku=e=>{ if(my!==runId) return off(); if(e.key in KEYS) release(KEYS[e.key]); };
    const off=()=>{ removeEventListener('keydown',kd); removeEventListener('keyup',ku); };
    addEventListener('keydown',kd); addEventListener('keyup',ku);
  }
  /* кнопка действия: иконку задаёт режим; серая, пока машина не стоит у метки */
  C.setActionIcon=icon=>{ if(act) act.querySelector('span').textContent=icon; };
  C.actionReady=()=>!!J.actMark;
  C.action=()=>{
    if(!joy||C.lock) return;
    const m=J.actMark;
    if(!m||!C.marks.includes(m)){ tone(300,.08,'sine',.06); return; }
    if(C.onAction) C.onAction(m);
  };
  function updAct(){
    const m=!C.lock&&!car.to&&markAt(car.node);
    if((m||null)===J.actMark) return;
    J.actMark=m||null;
    act.classList.toggle('on',!!m); act.classList.toggle('off',!m);
  }
  // на середине клетки: куда ехать дальше (или встать)
  function pickNext(){
    if(J.parked||J.held<0){ car.v=0; return false; }
    let d=-1;
    if(canGo(car.node,J.held)) d=J.held;
    else if(car.v>0&&car.dir>=0&&J.held!==opp(car.dir)&&canGo(car.node,car.dir)) d=car.dir;   // прямо до поворота
    if(d<0){ if(car.v>0) bump(); car.v=0; return false; }   // тупик или край карты
    if(car.dir>=0&&d!==car.dir&&d!==opp(car.dir)&&d<2) turnSay(d);
    if(car.v===0) SFX.rumble(.35);
    car.dir=d; car.to=[car.node[0]+DIRS[d][0],car.node[1]+DIRS[d][1]];
    return true;
  }
  function joyMove(dt){
    if(!car.to&&!pickNext()) return;
    car.v=Math.min(JSPEED,Math.max(car.v,90)+600*dt);
    let step=car.v*dt;
    while(step>0){
      if(J.held===opp(car.dir)){ const back=car.node; car.node=car.to; car.to=back; car.dir=opp(car.dir); }   // разворот
      const [tx,ty]=cCenter(car.to), dx=tx-car.x, dy=ty-car.y, dist=Math.hypot(dx,dy);
      if(dist>0.01){ const want=Math.atan2(dx,-dy)*57.2958; let diff=((want-car.ang)%360+540)%360-180; car.ang+=diff*Math.min(1,dt*14); }
      if(dist>step){ car.x+=dx/dist*step; car.y+=dy/dist*step; return; }
      car.x=tx; car.y=ty; step-=dist; car.node=car.to; car.to=null;
      const m=markAt(car.node);
      if(m){ J.parked=true; car.v=0; if(C.onPark) C.onPark(m); return; }   // у цели встаёт сама
      if(!pickNext()) return;
    }
  }

  /* кадр: едем по точкам пути, мягко поворачиваем, проверяем, не доехали ли до метки */
  const SPEED=260, JSPEED=220; let last=performance.now();
  function frame(now){
    if(my!==runId){ if(!document.querySelector('#sv.joymap')) app.classList.remove('cityjoy'); return; }
    const dt=Math.min(.05,(now-last)/1000); last=now;
    if(joy){
      if(!C.lock){ joyMove(dt); drawCar(); }
      updAct();
    }
    else if(car.path.length&&!C.lock){
      let rem=Math.hypot(car.path[0][0]-car.x,car.path[0][1]-car.y);
      for(let i=1;i<car.path.length;i++) rem+=Math.hypot(car.path[i][0]-car.path[i-1][0],car.path[i][1]-car.path[i-1][1]);
      car.v=Math.min(SPEED,car.v+700*dt,70+rem*3.4);
      let step=car.v*dt;
      while(step>0&&car.path.length){
        const p=car.path[0], dx=p[0]-car.x, dy=p[1]-car.y, d=Math.hypot(dx,dy);
        if(d>0.01){ const want=Math.atan2(dx,-dy)*57.2958; let diff=((want-car.ang)%360+540)%360-180; car.ang+=diff*Math.min(1,dt*14); }
        if(d<=step){ car.x=p[0]; car.y=p[1]; step-=d; car.node=C.tileOf(p[0],p[1]); car.path.shift(); }
        else { car.x+=dx/d*step; car.y+=dy/d*step; step=0; }
      }
      if(!car.path.length){ car.target=null; car.v=0; }
      drawCar(); drawRoute();
      for(const m of C.marks.slice()){
        const [mx,my2]=cCenter(m.tile);
        if(Math.hypot(mx-car.x,my2-car.y)<34&&C.onArrive){ C.onArrive(m); break; }
      }
    }
    requestAnimationFrame(frame);
  }
  drawCar(); requestAnimationFrame(frame);
  window.__city=C;
  return C;
}
