'use strict';
/* ---------- Такси в городе: возить пассажиров, пока не надоест ----------
   Человек на тротуаре машет рукой → подъехал, сел → на карте мигает, куда везти → довёз, монетка → следующий.
   Без проигрыша и без таймера. Если 12 с ничего не происходит — голос и мигающий путь до цели.
   Голос подробно объясняет первые две поездки, дальше говорит только «Едем в …» и хвалит на 5 и 10 монетках,
   остальное — звуками (Pavel 08.12: «слишком часто озвучен, надоедает»). 🔊 в городе выключает голос совсем. */
const TAXI_PAX=['🙋‍♀️','🙋‍♂️','🙋','🙋‍♀️','🙋‍♂️'];
const TAXI_TO={home:'Едем домой!',park:'Едем в парк!',shop:'Едем в магазин!',school:'Едем в школу!',playground:'Едем на площадку!'};
const TAXI_SAY={
  intro:['Поехали кататься по городу!','Нажимай на дорогу, и такси поедет туда.'],
  introJoy:['Поехали кататься по городу!','Нажимай на стрелки, и такси поедет.'],
  btnIn:'Нажми на кнопку, пусть садится!',
  btnOut:'Нажми на кнопку, пусть выходит!',
  wave:'Видишь, человек машет рукой? Поехали к нему!',
  next:'Ещё кто-то машет рукой! Поехали!',
  go:'Вези туда, где мигает!',
  hintDrop:'Вези пассажира туда, где мигает!',
  paid:'Приехали! Держи монетку!',
  five:'Ура! Уже пять монеток!',
  ten:'Ура! Уже десять монеток!',
  many:'Ура! Сколько монеток!',
  invite:'Хочешь покатать пассажиров? Нажми на город!'
};
const PIN=`<path d="M0 0 C-6 -14 -24 -24 -24 -44 A24 24 0 1 1 24 -44 C24 -24 6 -14 0 0 Z" fill="#E53935" stroke="${INK}" stroke-width="4"/><circle cx="0" cy="-44" r="10" fill="#fff"/>`;
const paxBadge=e=>`<circle r="30" fill="#fff" stroke="${INK}" stroke-width="4"/><text y="3" text-anchor="middle" dominant-baseline="central" font-size="42">${e}</text>`;

/* control: 'joystick' (по умолчанию, T-999) — стрелки и кнопка действия; 'touch' — ткнул в дорогу (как в T-992) */
function startCityTaxi(control){
  const my=++runId; curVid='taxi'; setStep('city','taxi');
  const joy=control!=='touch';
  const C=cityCreate({vid:'taxi',start:[8,5],control:joy?'joystick':'touch'});
  const T={phase:'pickup',mark:null,pax:null,place:null,lastKind:null,fares:0};
  C.taxi=T;
  C.onCarTap=()=>{ SFX.honk(); };
  const full=()=>C.coins<2;   // первые две поездки голос объясняет всё

  function newFare(first){
    if(my!==runId) return;
    const here=C.carTile();
    let pool=C.spots.filter(s=>{ const d=cityRouteLen(here,s.road); return d>=5&&d<=16; });
    if(!pool.length) pool=C.spots;
    const s=pick(pool), e=pick(TAXI_PAX);
    T.phase='pickup'; T.pax=e;
    T.mark=C.addMark({tile:s.road,at:s.at,color:'#43A047',svg:paxBadge(e),kind:'pickup'});
    C.idle=performance.now();
    tone(880,.12,'sine',.12); tone(1175,.22,'sine',.12,null,.12);   // «дзынь» — новый пассажир
    C.setActionIcon('🙋');
    if(first) C.say((joy?TAXI_SAY.introJoy:TAXI_SAY.intro).concat(TAXI_SAY.wave)); else if(full()) C.say(TAXI_SAY.next);
  }

  async function pickup(m){
    C.lock=true; C.stop(); m.remove(); T.mark=null; hush();
    SFX.door(); const [x,y]=m.at;
    // человек «садится»: значок летит в машину
    const g=svgEl('g',{},$('#cover')); g.innerHTML=paxBadge(T.pax);
    await tween(500,k=>g.setAttribute('transform',`translate(${(x+(C.car.x-x)*k).toFixed(1)} ${(y+(C.car.y-y)*k).toFixed(1)}) scale(${(1-.5*k).toFixed(2)})`));
    g.remove(); if(my!==runId) return;
    C.setRider(`<text y="3" text-anchor="middle" dominant-baseline="central" font-size="34">${T.pax}</text>`);
    // куда везти: другой вид места, чем в прошлый раз, и не рядом
    const kinds=Object.keys(TAXI_TO).filter(k=>k!==T.lastKind);
    const here=C.carTile();
    let pool=C.places.filter(p=>kinds.includes(p.k)&&cityRouteLen(here,p.door)>=6);
    if(!pool.length) pool=C.places.filter(p=>TAXI_TO[p.k]);
    const k=pick([...new Set(pool.map(p=>p.k))]), place=pick(pool.filter(p=>p.k===k));
    T.place=place; T.lastKind=k; T.phase='drop';
    T.mark=C.addMark({tile:place.door,at:place.c,color:'#FB8C00',svg:PIN,kind:'drop'});
    C.setActionIcon('🏁');
    C.lock=false; C.idle=performance.now();
    C.say(full()?[TAXI_TO[k],TAXI_SAY.go]:TAXI_TO[k]);
  }

  async function drop(m){
    C.lock=true; C.stop(); m.remove(); T.mark=null; hush();
    SFX.door(); C.setRider(null);
    const [px,py]=T.place.c;
    const g=svgEl('g',{},$('#cover')); g.innerHTML=paxBadge(T.pax);
    await tween(500,k=>g.setAttribute('transform',`translate(${(C.car.x+(px-C.car.x)*k).toFixed(1)} ${(C.car.y+(py-C.car.y)*k).toFixed(1)}) scale(${(.5+.5*k).toFixed(2)})`));
    sparkle(px,py); await wait(250); g.remove();
    if(my!==runId) return;
    const n=await C.addCoin(C.car.x,C.car.y);
    if(my!==runId) return;
    T.fares=n;
    const lines=n<=2?[TAXI_SAY.paid]:[];
    if(n%5===0){ SFX.win(); confetti(); lines.push(n===5?TAXI_SAY.five:n===10?TAXI_SAY.ten:TAXI_SAY.many); }
    C.lock=false;
    if(lines.length) C.say(lines);
    await wait(1400);
    newFare(false);
  }

  C.onArrive=m=>{   // касание: доехал — сразу садится / выходит
    if(joy||C.lock||m!==T.mark) return;
    (T.phase==='pickup'?pickup:drop)(m);
  };
  // джойстик: доехал — встал, кнопка прыгает; первые две поездки голос говорит, что нажать
  const btnSay=()=>C.say(T.phase==='pickup'?TAXI_SAY.btnIn:TAXI_SAY.btnOut);
  C.onPark=m=>{ if(m!==T.mark) return; tone(1175,.12,'sine',.1); C.idle=performance.now(); if(full()) btnSay(); };
  C.onAction=m=>{ if(C.lock||m!==T.mark) return; (T.phase==='pickup'?pickup:drop)(m); };

  // подсказка через 12 с, если стоим и ничего не делаем
  (async()=>{
    while(my===runId){
      await wait(1000);
      if(my!==runId||C.lock||C.moving()||!T.mark||performance.now()-C.idle<12000) continue;
      C.idle=performance.now();
      if(joy&&C.actionReady()){ btnSay(); continue; }   // стоит у цели — напомнить про кнопку
      C.say(T.phase==='pickup'?TAXI_SAY.wave:TAXI_SAY.hintDrop);
      T.mark.big(true); C.hintRoute(T.mark.tile);
      const mk=T.mark; setTimeout(()=>{ if(mk.el) mk.big(false); },3500);
    }
  })();

  newFare(true);
}

/* фразы режима для каталога озвучки (phraseCatalog в index.html) */
function taxiCityPhrases(add){
  const EX='[excited]', CH='[cheerfully]', CUR='[curious]';
  TAXI_SAY.intro.forEach((t,i)=>add(t,i?CH:EX));
  add(TAXI_SAY.introJoy[1],CH); add(TAXI_SAY.btnIn,CH); add(TAXI_SAY.btnOut,CH);
  cityPhrases(add);   // «Налево!» / «Направо!» — голос движка (js/city.js)
  add(TAXI_SAY.wave,CUR); add(TAXI_SAY.next,EX); add(TAXI_SAY.go,CH); add(TAXI_SAY.hintDrop,CH);
  add(TAXI_SAY.paid,null,'[excited] Приехали! [laughs] Держи монетку!');
  add(TAXI_SAY.five,EX); add(TAXI_SAY.ten,EX); add(TAXI_SAY.many,null,'[excited] Ура-а! [laughs] Сколько монеток!');
  Object.values(TAXI_TO).forEach(t=>add(t,EX));
  add(TAXI_SAY.invite,CUR);
}
CITY_MODES.taxi={start:startCityTaxi,invite:TAXI_SAY.invite};
