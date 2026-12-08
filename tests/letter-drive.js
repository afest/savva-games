// Проводит этап «Нарисуй букву» настоящей мышью: цвет в палитре, обводка, буква сама.
// Траектории — «кривые» детские обводки из tests/letter-noise.js (подключается в страницу здесь же).
const path = require("path");

async function ensureNoise(page) {
  if (!(await page.evaluate(() => !!window.__kid))) await page.addScriptTag({ path: path.join(__dirname, "letter-noise.js") });
}
const lst = (page) => page.evaluate(() => { const L = window.__letter, sc = L && L.st.lastScore; return L ? { phase: L.st.phase, ch: L.st.ch, target: L.st.target, pass: sc ? sc.pass : null, score: sc ? Math.round(sc.score * 100) : null, stars: sc ? sc.stars : null, done: [...L.st.done] } : null; });

async function waitPhase(page, ph, timeout) {
  await page.waitForFunction((ph) => window.__letter && window.__letter.st.phase === ph, ph, { timeout: timeout || 20000 });
}
// какую палитру нажать: верный цвет или любой другой
async function clickColor(page, right) {
  const sel = await page.evaluate((right) => {
    const t = window.__letter.st.target, sw = [...document.querySelectorAll("#palette .sw")];
    return sw.findIndex((b) => (right ? b.dataset.c === t : b.dataset.c !== t));
  }, right);
  await (await page.$$("#palette .sw"))[sel].click();
}
// нарисовать букву drawn с дрожью amp: free=true — со сдвигом, наклоном и другим размером, как без контура
async function drawKid(page, drawn, amp, seed, free) {
  await ensureNoise(page);
  const strokes = await page.evaluate(({ drawn, amp, seed, free }) => {
    const m = document.querySelector("#lt").getScreenCTM();
    return window.__kid.kidInk(drawn, amp, seed, free).map((l) => l.filter((_, i) => i % 2 === 0 || i === l.length - 1).map(([x, y]) => [m.a * x + m.c * y + m.e, m.b * x + m.d * y + m.f]));
  }, { drawn, amp, seed, free });
  for (const l of strokes) {
    await page.mouse.move(l[0][0], l[0][1]);
    await page.mouse.down();
    for (const [x, y] of l.slice(1)) await page.mouse.move(x, y);
    await page.mouse.up();
    await page.waitForTimeout(60);
  }
}
// каракуля зигзагом по полосе контура: amp — размах поперёк штриха, period — частота (в точках прописи)
async function drawZigzag(page, ch, amp, period) {
  await ensureNoise(page);
  const strokes = await page.evaluate(({ ch, amp, period }) => { const m = document.querySelector("#lt").getScreenCTM(); return window.__kid.zigzag(ch, amp, period, 5).map((l) => l.map(([x, y]) => [m.a * x + m.e, m.d * y + m.f])); }, { ch, amp, period });
  for (const l of strokes) { await page.mouse.move(l[0][0], l[0][1]); await page.mouse.down(); for (const [x, y] of l.slice(1)) await page.mouse.move(x, y); await page.mouse.up(); await page.waitForTimeout(60); }
}
module.exports = { lst, waitPhase, clickColor, drawKid, drawZigzag, ensureNoise };
