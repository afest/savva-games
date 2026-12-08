// Город и такси без окна: отвезти N пассажиров подряд кликами по карте, снять экраны.
// node tests/test-city.js <папка-скриншотов> <index.html или http://…> [N=10]
const { chromium } = require("D:/repos/_screenshot-tool/node_modules/playwright");
const path = require("path");
const OUT = process.argv[2];
const URL = /^https?:/.test(process.argv[3]) ? process.argv[3] : "file:///" + path.resolve(process.argv[3]).replace(/\\/g, "/");
const N = +(process.argv[4] || 10);

(async () => {
  const browser = await chromium.launch({ headless: true, args: ["--autoplay-policy=no-user-gesture-required"] });
  const ctx = await browser.newContext({ viewport: { width: 1024, height: 768 }, deviceScaleFactor: 1, hasTouch: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => { errors.push(e.message); console.log("pageerror:", e.message); });
  page.on("console", (m) => { if (m.type() === "error" && !/URL scheme "file"/.test(m.text())) { errors.push(m.text()); console.log("console:", m.text()); } });
  await page.goto(URL);
  await page.click("#startBtn");
  await page.waitForTimeout(300);
  // вход из финала такси: кнопка города рядом со стрелкой
  await page.evaluate(() => finale("taxi"));
  await page.waitForTimeout(900);
  await page.screenshot({ path: `${OUT}/city-a-finale.png` });
  await page.click(".citybtn", { force: true });
  await page.waitForFunction(() => window.__city && window.__city.taxi && window.__city.alive());
  console.log("вход из финала: ок");
  // вход из меню: карточка «Город»
  await page.click("#homeBtn");
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${OUT}/city-b-menu.png` });
  await page.click(".citycard");
  await page.waitForTimeout(600);
  console.log("вход из меню:", await page.evaluate(() => window.__city.alive() ? "ок" : "нет"));
  console.log("такси по умолчанию:", await page.evaluate(() => window.__city.control));
  // этот тест — прежний режим касания (T-992); джойстик проверяет tests/test-city-joy.js
  await page.evaluate(() => startCityTaxi("touch"));
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${OUT}/city-0-start.png` });

  // экранные координаты точки карты
  const scr = (x, y) => page.evaluate(([x, y]) => { const m = document.querySelector("#sv").getScreenCTM(); return [m.a * x + m.e, m.d * y + m.f]; }, [x, y]);
  const state = () => page.evaluate(() => { const C = window.__city, T = C.taxi; return { phase: T.phase, mark: T.mark && T.mark.tile, coins: C.coins, lock: C.lock }; });

  // считаем, что говорит голос: по фразам на каждую поездку
  await page.evaluate(() => { window.__says = []; const o = window.say; window.say = function (t, l) { window.__says.push([].concat(t).join(" | ")); return o(t, l); }; });
  const takeSays = () => page.evaluate(() => window.__says.splice(0));
  const fare = async (i) => {
    for (const want of ["pickup", "drop"]) {
      await page.waitForFunction((w) => { const T = window.__city.taxi; return T.phase === w && T.mark && !window.__city.lock; }, want, { timeout: 15000 });
      const s = await state();
      const [x, y] = await scr(s.mark[0] * 60 + 30, s.mark[1] * 60 + 30);
      await page.mouse.click(x, y);
      await page.waitForFunction((tile) => { const T = window.__city.taxi; return !T.mark || T.mark.tile !== tile; }, s.mark, { timeout: 15000 });
    }
    await page.waitForFunction((n) => window.__city.coins >= n, i + 1, { timeout: 10000 });
  };

  const t0 = Date.now();
  for (let i = 0; i < N; i++) {
    for (const want of ["pickup", "drop"]) {
      await page.waitForFunction((w) => { const T = window.__city.taxi; return T.phase === w && T.mark && !window.__city.lock; }, want, { timeout: 15000 });
      const s = await state();
      const [x, y] = await scr(s.mark[0] * 60 + 30, s.mark[1] * 60 + 30);
      await page.mouse.click(x, y);
      if (i === 0) {
        await page.waitForTimeout(want === "pickup" ? 450 : 700);
        await page.screenshot({ path: `${OUT}/city-${want === "pickup" ? 1 : 2}-route.png` });
      }
      // ждём, пока доедет и метка сменится
      await page.waitForFunction((tile) => { const T = window.__city.taxi; return !T.mark || T.mark.tile !== tile; }, s.mark, { timeout: 15000 });
    }
    await page.waitForFunction((n) => window.__city.coins >= n, i + 1, { timeout: 10000 });
    if (i === 4) await page.screenshot({ path: `${OUT}/city-3-five.png` });
    console.log(`  поездка ${i + 1}: голос —`, JSON.stringify(await takeSays()));
  }
  const end = await state();
  console.log(`пассажиров: ${end.coins} за ${((Date.now() - t0) / 1000).toFixed(0)} с, ошибок: ${errors.length}`);

  // 🔊 → 🔇: голос молчит две поездки подряд
  await page.click("#sayBtn");
  const icon = await page.$eval("#sayBtn", (b) => b.textContent);
  await takeSays();
  await fare(end.coins); await fare(end.coins + 1);
  const quiet = await takeSays();
  console.log(`выключатель: ${icon}, за 2 поездки без голоса сказано: ${quiet.length}`);
  if (icon !== "🔇" || quiet.length) errors.push("голос не выключился");

  // подсказка через 12 с бездействия (голос выключен — только мигающий путь)
  await page.waitForFunction(() => window.__city.taxi.phase === "pickup" && window.__city.taxi.mark, null, { timeout: 15000 });
  await page.waitForTimeout(13500);
  await page.screenshot({ path: `${OUT}/city-4-hint.png` });
  console.log("подсказка без голоса, сказано:", (await takeSays()).length);
  // выключатель запоминается и после выхода в меню 🔊 снова «повторить»
  await page.click("#homeBtn"); await page.waitForTimeout(200);
  const menuIcon = await page.$eval("#sayBtn", (b) => b.textContent);
  await page.click(".citycard"); await page.waitForTimeout(300);
  const back = await page.$eval("#sayBtn", (b) => b.textContent);
  console.log(`в меню: ${menuIcon}, снова в городе: ${back}`);
  if (menuIcon !== "🔊" || back !== "🔇") errors.push("выключатель не запомнился");
  console.log("нет записи для:", JSON.stringify(await page.evaluate(() => [...window.__missing])));
  await browser.close();
  console.log("ошибок всего:", errors.length, errors.join("; "));
  if (errors.length || end.coins < N) process.exit(1);
})().catch((e) => { console.error(e); process.exit(1); });
