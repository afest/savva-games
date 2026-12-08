const { chromium } = require("D:/repos/_screenshot-tool/node_modules/playwright");
const path = require("path");
const LD = require("./letter-drive");
const OUT = process.argv[2];
const URL = /^https?:/.test(process.argv[3]) ? process.argv[3] : "file:///" + path.resolve(process.argv[3]).replace(/\\/g, "/");
const ONLY = process.argv[4] ? process.argv[4].split(",") : ["dump", "fire", "exc", "taxi", "bus", "amb"];

async function dragAll(page, sel) {
  const moves = await page.evaluate((sel) => {
    const svg = document.querySelector("#sv");
    const m = svg.getScreenCTM();
    const toScr = (x, y) => { const p = svg.createSVGPoint(); p.x = x; p.y = y; const q = p.matrixTransform(m); return [q.x, q.y]; };
    // сверху вниз: верхнюю деталь хватает и рука, нижнюю может закрыть соседняя (мигалка скорой под кузовом)
    return [...document.querySelectorAll(sel)].reverse().map((g) => {
      const st = g.__st;
      return { from: toScr(st.home[0] + st.dx, st.home[1] + st.dy), to: toScr(st.home[0] + 20, st.home[1] + 15) };
    });
  }, sel);
  for (const mv of moves) {
    await page.mouse.move(mv.from[0], mv.from[1]);
    await page.mouse.down();
    await page.mouse.move(mv.to[0], mv.to[1], { steps: 8 });
    await page.mouse.up();
    await page.waitForTimeout(220);
  }
}
const ORDER_SEED = (vid) => ["dump", "fire", "exc", "taxi", "bus", "amb"].indexOf(vid);
const step = (page) => page.evaluate(() => { const s = document.querySelector("#steps span.on"); return s ? s.textContent : "menu"; });

(async () => {
  const browser = await chromium.launch({ headless: true, args: ["--autoplay-policy=no-user-gesture-required"] });
  const ctx = await browser.newContext({ viewport: { width: 1024, height: 768 }, deviceScaleFactor: 1, hasTouch: true });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => console.log("pageerror:", e.message));
  page.on("console", (m) => { if (m.type() === "error") console.log("console:", m.text()); });
  await page.goto(URL);
  await page.click("#startBtn");
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${OUT}/0-menu.png` });

  for (const vid of ONLY) {
    await page.click("#homeBtn").catch(() => {});
    await page.waitForTimeout(200);
    await page.click(`.card[data-v="${vid}"]`);
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${OUT}/${vid}-1-build.png` });
    await dragAll(page, "#tray .dr");
    await page.waitForSelector(".sw", { state: "visible", timeout: 20000 });
    await page.waitForTimeout(300);
    const targets = await page.evaluate(() => [...document.querySelectorAll("#veh [data-paint]")].slice(0, 5).map((el) => { const r = el.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }));
    const sw = await page.$$(".sw");
    for (let i = 0; i < targets.length; i++) { await sw[(i * 3) % sw.length].click(); await page.mouse.click(targets[i][0], targets[i][1]); }
    await page.click(".ok", { force: true });
    await page.waitForTimeout(2800);
    const vb = await page.evaluate(() => { const r = document.querySelector("#veh").getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
    await page.mouse.click(vb[0], vb[1]);
    await page.waitForTimeout(1800);
    await page.screenshot({ path: `${OUT}/${vid}-3-act1.png` });
    await page.waitForTimeout(vid === "exc" ? 5000 : 4500);
    await page.mouse.click(vb[0], vb[1]);
    await page.waitForTimeout(2200);
    await page.screenshot({ path: `${OUT}/${vid}-4-act2.png` });
    await page.waitForTimeout(vid === "exc" ? 7500 : 4500);
    await page.screenshot({ path: `${OUT}/${vid}-5-nudge.png` });
    await page.click(".next", { force: true });
    await page.waitForTimeout(500);
    await dragAll(page, "#tray .dr");
    await page.waitForTimeout(400);
    console.log(vid, "после пазла шаг:", await step(page));
    // ждём следующий шаг
    await page.waitForFunction(() => { const s = document.querySelector("#steps span.on"); return s && s.textContent !== "🧩"; }, null, { timeout: 20000 });
    await page.waitForTimeout(500);
    if ((await step(page)) === "🔢") {
      await page.screenshot({ path: `${OUT}/${vid}-6-count.png` });
      const n = await page.$$eval(".ppl", (a) => a.length);
      for (let i = 0; i < n; i++) {
        const box = await page.evaluate((i) => { const r = document.querySelectorAll(".ppl")[i].getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, i);
        await page.mouse.click(box[0], box[1]);
        await page.waitForTimeout(2000);
      }
      await page.waitForSelector(".countq.on", { timeout: 10000 });
      await page.waitForTimeout(300);
      await page.screenshot({ path: `${OUT}/${vid}-7-count-q.png` });
      await page.click(`.countq .opt[data-v="${n}"]`);
      await page.waitForFunction(() => { const s = document.querySelector("#steps span.on"); return s && s.textContent === "🔤"; }, null, { timeout: 20000 });
      await page.waitForTimeout(400);
    }
    await page.screenshot({ path: `${OUT}/${vid}-8-word.png` });
    await dragAll(page, "#tray .dr");
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${OUT}/${vid}-9-word-done.png` });
    // ✏️ первая буква машины: цвет → по контуру → сам (кривой детской линией, tests/letter-noise.js)
    await page.waitForFunction(() => { const s = document.querySelector("#steps span.on"); return s && s.textContent === "✏️"; }, null, { timeout: 20000 });
    await page.waitForSelector("#palette .sw", { state: "visible" });
    await page.waitForTimeout(300);
    const ch = (await LD.lst(page)).ch;
    await LD.clickColor(page, true);
    await LD.waitPhase(page, "trace");
    await page.waitForTimeout(1300);
    await page.screenshot({ path: `${OUT}/${vid}-9a-letter-trace.png` });
    await LD.drawKid(page, ch, 6, 100 + ORDER_SEED(vid), false);
    await LD.waitPhase(page, "free", 25000);
    await LD.drawKid(page, ch, 5, 200 + ORDER_SEED(vid), true);
    await page.waitForTimeout(150);
    await page.screenshot({ path: `${OUT}/${vid}-9b-letter-free.png` });
    console.log(vid, "буква", ch, (await LD.lst(page)).pass ? "засчитана" : "НЕ засчитана");
    const nq = await page.evaluate((vid) => VEH[vid].quiz.length, vid);
    for (let q = 0; q < nq; q++) {
      await page.waitForSelector(".opt", { timeout: 25000 });
      await page.waitForTimeout(300);
      const ans = await page.evaluate(({ vid, q }) => {
        const ok = VEH[vid].quiz[q].opts.find((o) => o.ok).t;
        const btns = [...document.querySelectorAll(".opt")];
        return { ok: btns.findIndex((b) => b.querySelector("span").textContent === ok), n: btns.length };
      }, { vid, q });
      const opts = await page.$$(".opt");
      if (q === 0) await page.screenshot({ path: `${OUT}/${vid}-10-quiz.png` });
      await opts[ans.ok].click();
      await page.waitForTimeout(200);
      await page.waitForFunction(() => !document.querySelector(".opt.yes"), null, { timeout: 20000 });
    }
    await page.waitForSelector(".final", { timeout: 20000 });
    console.log(vid, "финал ок");
  }
  console.log("нет записи для:", JSON.stringify(await page.evaluate(() => [...window.__missing])));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
