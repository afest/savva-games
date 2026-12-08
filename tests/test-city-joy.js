// Город на джойстике (T-999) без окна: стрелки мышью по кнопкам пульта, посадка и высадка кнопкой действия.
// node tests/test-city-joy.js <папка-скриншотов> <index.html или http://…> [N=5]
// Проверяет: раскладку (пульт и кнопки не лежат на карте), край карты и дом (не въезжает), серую кнопку вдали,
// N поездок подряд только стрелками, машина всё время на дороге, «Налево!/Направо!» не чаще раза в 4 с.
const { chromium } = require("D:/repos/_screenshot-tool/node_modules/playwright");
const path = require("path");
const OUT = process.argv[2];
const URL = /^https?:/.test(process.argv[3]) ? process.argv[3] : require("url").pathToFileURL(path.resolve(process.argv[3])).href;
const N = +(process.argv[4] || 5);

(async () => {
  const browser = await chromium.launch({ headless: true, args: ["--autoplay-policy=no-user-gesture-required"] });
  const ctx = await browser.newContext({ viewport: { width: 1024, height: 748 }, deviceScaleFactor: 1, hasTouch: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => { errors.push(e.message); console.log("pageerror:", e.message); });
  page.on("console", (m) => { if (m.type() === "error" && !/URL scheme "file"|Failed to load resource/.test(m.text())) { errors.push(m.text()); console.log("console:", m.text()); } });
  await page.goto(URL);
  await page.click("#startBtn");
  await page.waitForTimeout(300);
  await page.click(".citycard");
  await page.waitForFunction(() => window.__city && window.__city.taxi && window.__city.alive());
  const ctl = await page.evaluate(() => window.__city.control);
  console.log("управление:", ctl);
  if (ctl !== "joystick") errors.push("такси не на джойстике");

  // голос и «машина вне дороги» — считаем прямо в странице
  await page.evaluate(() => {
    window.__says = []; const o = window.say; window.say = function (t, l) { window.__says.push([[].concat(t).join(" | "), performance.now()]); return o(t, l); };
    window.__offroad = 0;
    const C = window.__city; (function chk() { if (!C.alive()) return; const t = C.carTile(); if (!cIsRoad(t[0], t[1])) window.__offroad++; requestAnimationFrame(chk); })();
  });

  // раскладка: края кнопок и карты (карта — фактический прямоугольник внутри svg)
  const lay = await page.evaluate(() => {
    const r = (s) => { const b = document.querySelector(s).getBoundingClientRect(); return { x: Math.round(b.left), y: Math.round(b.top), r: Math.round(b.right), b: Math.round(b.bottom) }; };
    const sv = document.querySelector("#sv"), m = sv.getScreenCTM(), vb = sv.viewBox.baseVal;
    const map = { x: Math.round(m.e), y: Math.round(m.f), r: Math.round(m.e + vb.width * m.a), b: Math.round(m.f + vb.height * m.d) };
    return { map, home: r("#homeBtn"), say: r("#sayBtn"), pad: r(".cpad"), act: r(".cact"), coins: r(".joycoins"), scale: +m.a.toFixed(3), W: innerWidth, H: innerHeight };
  });
  console.log("раскладка:", JSON.stringify(lay));
  const hit = (a, b) => a.x < b.r && b.x < a.r && a.y < b.b && b.y < a.b;
  for (const k of ["home", "say", "pad", "act", "coins"]) if (hit(lay[k], lay.map)) errors.push(`${k} лежит на карте`);
  if (lay.map.r > lay.W || lay.map.b > lay.H || lay.act.r > lay.W || lay.act.b > lay.H) errors.push("что-то за краем экрана");
  await page.screenshot({ path: `${OUT}/joy-0-start.png` });

  // кнопки пульта
  const btn = {};
  for (const d of ["up", "down", "left", "right"]) {
    const b = await page.$eval(`.cpad button[data-d="${d}"]`, (e) => { const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
    btn[d] = b;
  }
  const act = await page.$eval(".cact", (e) => { const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
  let holding = null;
  const hold = async (d) => { if (holding === d) return; if (holding) await page.mouse.up(); await page.mouse.move(...btn[d]); await page.mouse.down(); holding = d; };
  const free = async () => { if (holding) { await page.mouse.up(); holding = null; } };
  const st = () => page.evaluate(() => { const C = window.__city, T = C.taxi; return { node: C.car.node, to: C.car.to, phase: T.phase, mark: T.mark && T.mark.tile, coins: C.coins, lock: C.lock, parked: C.joy.parked, ready: C.actionReady(), actCls: document.querySelector(".cact").className }; });

  // серая кнопка вдали от цели: нажатие ничего не меняет
  let s0 = await st();
  await page.mouse.click(...act); await page.waitForTimeout(200);
  let s1 = await st();
  console.log("кнопка вдали:", s0.actCls, "→ фаза", s1.phase, s1.mark && s1.mark.join(","));
  if (!/off/.test(s0.actCls) || s1.phase !== s0.phase || String(s1.mark) !== String(s0.mark)) errors.push("кнопка вдали сработала");

  // край карты и дом: ставим машину на левую дорогу [0,2] и жмём влево (край) и вправо (квартал)
  const put = (t) => page.evaluate((t) => { const C = window.__city, c = C.car; c.node = t; c.to = null; c.v = 0; [c.x, c.y] = cCenter(t); C.joy.parked = false; }, t);
  await put([0, 2]);
  for (const d of ["left", "right"]) {
    await hold(d); await page.waitForTimeout(600); await free();
    const s = await st();
    console.log(`у края, ${d}: клетка ${s.node}, едет к ${s.to}`);
    if (String(s.node) !== "0,2" || s.to) errors.push(`въехал ${d === "left" ? "за край" : "в дом"}`);
  }
  await hold("up"); await page.waitForTimeout(300); await free(); await page.waitForTimeout(400);
  const su = await st();
  console.log("вверх от [0,2]:", String(su.node));
  if (String(su.node) === "0,2") errors.push("вверх не поехал");
  await put([8, 5]);

  // поездка: путь по дорогам → отрезки → держим стрелку отрезка, на подходе к повороту жмём следующую
  const DN = { "1,0": "right", "-1,0": "left", "0,1": "down", "0,-1": "up" };
  async function driveTo(target) {
    const route = await page.evaluate((t) => cityRoute(window.__city.car.node, t), target);
    if (!route || route.length < 2) return;
    const segs = [];
    for (let i = 1; i < route.length; i++) {
      const d = DN[[route[i][0] - route[i - 1][0], route[i][1] - route[i - 1][1]].join(",")];
      if (segs.length && segs[segs.length - 1].d === d) segs[segs.length - 1].end = route[i]; else segs.push({ d, end: route[i] });
    }
    for (let i = 0; i < segs.length; i++) {
      await hold(segs[i].d);
      if (i < segs.length - 1) await page.waitForFunction((e) => { const c = window.__city.car; return (c.to && c.to[0] === e[0] && c.to[1] === e[1]) || (c.node[0] === e[0] && c.node[1] === e[1]); }, segs[i].end, { timeout: 15000, polling: 16 });
    }
    await page.waitForFunction(() => window.__city.joy.parked && window.__city.actionReady(), null, { timeout: 15000 });
    await free();
  }

  const t0 = Date.now();
  for (let i = 0; i < N; i++) {
    for (const want of ["pickup", "drop"]) {
      await page.waitForFunction((w) => { const T = window.__city.taxi; return T.phase === w && T.mark && !window.__city.lock; }, want, { timeout: 15000 });
      const s = await st();
      await driveTo(s.mark);
      await page.waitForTimeout(150);
      const p = await st();
      if (!/on/.test(p.actCls)) errors.push(`у цели кнопка не загорелась (${want})`);
      if (i === 0) await page.screenshot({ path: `${OUT}/joy-${want === "pickup" ? 1 : 2}-at-target.png` });
      await page.mouse.click(...act);
      await page.waitForFunction((tile) => { const T = window.__city.taxi; return !T.mark || String(T.mark.tile) !== String(tile); }, s.mark, { timeout: 15000 });
    }
    await page.waitForFunction((n) => window.__city.coins >= n, i + 1, { timeout: 10000 });
    console.log(`  поездка ${i + 1}: ок`);
  }
  const end = await st();
  const says = await page.evaluate(() => window.__says);
  const turns = says.filter((x) => /^(Налево|Направо)!$/.test(x[0]));
  let minGap = 1e9; for (let i = 1; i < turns.length; i++) minGap = Math.min(minGap, turns[i][1] - turns[i - 1][1]);
  console.log(`пассажиров: ${end.coins} за ${((Date.now() - t0) / 1000).toFixed(0)} с; повороты голосом: ${turns.length}, мин. промежуток ${turns.length > 1 ? (minGap / 1000).toFixed(1) + " с" : "—"}`);
  console.log("всё сказанное:", JSON.stringify(says.map((x) => x[0])));
  if (turns.length > 1 && minGap < 3900) errors.push("повороты озвучены чаще раза в 4 с");
  const off = await page.evaluate(() => window.__offroad);
  console.log("кадров вне дороги:", off);
  if (off) errors.push("машина съезжала с дороги");

  // выход в меню: шапка возвращается
  await page.click("#homeBtn"); await page.waitForTimeout(300);
  const menuJoy = await page.evaluate(() => document.querySelector("#app").classList.contains("cityjoy"));
  console.log("в меню раскладка джойстика снята:", !menuJoy);
  if (menuJoy) errors.push("раскладка джойстика осталась в меню");
  console.log("нет записи для:", JSON.stringify(await page.evaluate(() => [...(window.__missing || [])])));
  await browser.close();
  console.log("ошибок всего:", errors.length, errors.join("; "));
  if (errors.length || end.coins < N) process.exit(1);
})().catch((e) => { console.error(e); process.exit(1); });
