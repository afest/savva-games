// Буквы без окна, настоящей мышью:
//   1) кривая детская обводка проходит — и по контуру, и сама (самосвал, С);
//   2) чужая буква не проходит — О вместо П по контуру, Т вместо Э без контура;
//   3) «Весь алфавит» открывается из меню, звёздочки лежат в localStorage.
// node tests/test-letters.js <папка-скриншотов> <index.html или http://…>
const { chromium } = require("D:/repos/_screenshot-tool/node_modules/playwright");
const path = require("path");
const D = require("./letter-drive");
const OUT = process.argv[2];
const URL = /^https?:/.test(process.argv[3]) ? process.argv[3].replace(/\/?$/, "/") : "file:///" + path.resolve(process.argv[3]).replace(/\\/g, "/");
let failed = 0;
const check = (ok, msg) => { console.log((ok ? "✓ " : "✗ ") + msg); if (!ok) failed++; };

(async () => {
  const browser = await chromium.launch({ headless: true, args: ["--autoplay-policy=no-user-gesture-required"] });
  const ctx = await browser.newContext({ viewport: { width: 1024, height: 768 }, deviceScaleFactor: 1, hasTouch: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => { errors.push(e.message); console.log("pageerror:", e.message); });
  page.on("console", (m) => { if (m.type() === "error" && !/URL scheme "file"/.test(m.text())) { errors.push(m.text()); console.log("console:", m.text()); } });
  const says = () => page.evaluate(() => window.__says.slice());
  const open = async (go) => {
    await page.goto(URL + "?go=" + go);
    await page.click("#startBtn");
    await page.evaluate(() => { window.__says = []; const o = window.say; window.say = function (t, l) { window.__says.push([].concat(t).join(" | ")); return o(t, l); }; window.__go(); });
    await page.waitForSelector("#palette .sw", { state: "visible" });
    await page.waitForTimeout(400);
  };
  const toTrace = async () => { await D.clickColor(page, true); await D.waitPhase(page, "trace"); await page.waitForTimeout(300); };

  /* 1. кривая обводка проходит */
  await open("dump:letter");
  let st = await D.lst(page);
  check(st.ch === "С", "у самосвала буква С: " + st.ch);
  await page.screenshot({ path: `${OUT}/letter-1-color.png` });
  await D.clickColor(page, false);
  await page.waitForTimeout(300);
  st = await D.lst(page);
  const last = (await says()).pop() || "";
  check(st.phase === "color" && /^Нет, это .+ \| Найди .+!$/.test(last), "неверный цвет не принят, голос: «" + last + "»");
  await toTrace();
  check(true, "верный цвет → обводка");
  await page.screenshot({ path: `${OUT}/letter-2-trace.png` });
  // каракуля зигзагом по полосе контура (баг, найденный Pavel'ом 08.12) — не засчитывается
  await D.drawZigzag(page, "С", 12, 3);
  await page.waitForTimeout(300);
  st = await D.lst(page);
  check(st.pass === false && st.stars === 1, `каракуля зигзагом по контуру: ${st.stars}★ (${st.score} из 100), не засчитана`);
  await page.screenshot({ path: `${OUT}/letter-2b-zigzag.png` });
  const after = await page.evaluate(() => ({ ink: window.__letter.st.ink.length, hop: document.querySelector(".lt-erase").classList.contains("hint") }));
  check(after.ink > 0 && after.hop, "после неудачи рисунок остаётся, губка прыгает — стирает сам ребёнок");
  await page.click(".lt-erase", { force: true });
  await page.waitForTimeout(200);
  check((await page.evaluate(() => window.__letter.st.ink.length + document.querySelectorAll("#ltInk polyline").length)) === 0, "кнопка 🧽 стёрла рисунок");
  await D.drawKid(page, "С", 8, 11, false);
  await page.waitForTimeout(150);
  await page.screenshot({ path: `${OUT}/letter-3-traced.png` });
  st = await D.lst(page);
  check(st.pass === true, `кривая обводка по контуру засчитана: ${st.stars}★ (${st.score} из 100)`);
  check(await page.evaluate(() => document.querySelectorAll("#ltScore text.on").length === window.__letter.st.lastScore.stars && document.querySelector("#ltScore").style.opacity === "1"), "звёзды показаны рядом с буквой");
  await D.waitPhase(page, "free", 25000);
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${OUT}/letter-4-free.png` });
  await D.drawKid(page, "С", 6, 12, true);
  await page.waitForTimeout(150);
  await page.screenshot({ path: `${OUT}/letter-5-free-drawn.png` });
  check((await D.lst(page)).pass === true, "кривая буква сама, со сдвигом и наклоном, засчитана");
  await page.waitForFunction(() => { const s = document.querySelector("#steps span.on"); return s && s.textContent === "❓"; }, null, { timeout: 25000 });
  check(true, "после буквы — вопросы");
  check((await page.evaluate(() => JSON.parse(localStorage.getItem("savva-letters-done") || "[]"))).includes("С"), "С отмечена в localStorage");

  /* 2. чужая буква не проходит */
  await open("fire:letter");
  await toTrace();
  await D.drawKid(page, "О", 6, 21, false);
  await page.waitForTimeout(400);
  st = await D.lst(page);
  check(st.ch === "П" && st.phase === "trace" && st.pass === false, "по контуру П: нарисованная О не засчитана");
  await page.screenshot({ path: `${OUT}/letter-6-foreign-trace.png` });
  await open("exc:letter");
  await toTrace();
  await D.drawKid(page, "Э", 6, 31, false);
  await D.waitPhase(page, "free", 25000);
  await page.waitForTimeout(300);
  await D.drawKid(page, "Т", 6, 32, true);
  await page.waitForTimeout(400);
  st = await D.lst(page);
  check(st.ch === "Э" && st.phase === "free" && st.pass === false, "без контура Э: нарисованная Т не засчитана");
  await page.screenshot({ path: `${OUT}/letter-7-foreign-free.png` });

  /* 3. весь алфавит */
  await page.goto(URL);
  await page.click("#startBtn");
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${OUT}/letter-8-menu.png` });
  await page.click(".abccard");
  await page.waitForSelector(".abc-k");
  const grid = await page.evaluate(() => ({ n: document.querySelectorAll(".abc-k").length, done: [...document.querySelectorAll(".abc-k.done")].map((b) => b.dataset.ch), hint: (document.querySelector(".abc-k.hint") || {}).dataset }));
  check(grid.n === 33 && grid.done.includes("С"), `алфавит из меню: ${grid.n} букв, со звёздочкой: ${grid.done.join(" ")}`);
  await page.screenshot({ path: `${OUT}/letter-9-alphabet.png` });
  await page.click('.abc-k[data-ch="Б"]');
  await page.waitForSelector("#palette .sw", { state: "visible" });
  await page.waitForTimeout(300);
  await toTrace();
  await D.drawKid(page, "Б", 5, 41, false);
  await D.waitPhase(page, "free", 25000);
  await page.waitForTimeout(300);
  await D.drawKid(page, "Б", 5, 42, true);
  await page.waitForSelector(".abc-k", { timeout: 25000 });
  await page.waitForTimeout(300);
  const g2 = await page.evaluate(() => ({ done: [...document.querySelectorAll(".abc-k.done")].map((b) => b.dataset.ch), hint: (document.querySelector(".abc-k.hint") || {}).textContent, ls: JSON.parse(localStorage.getItem("savva-letters-done") || "[]") }));
  const bs = await page.evaluate(() => JSON.parse(localStorage.getItem("savva-letters-stars") || "{}").Б);
  check(g2.done.includes("Б") && g2.ls.includes("Б") && bs >= 2, `Б нарисована в алфавите → ${bs}★ в сетке и localStorage; дальше прыгает: ${g2.hint}`);
  await page.screenshot({ path: `${OUT}/letter-10-alphabet-after.png` });

  check(!errors.length, "ошибок на странице нет" + (errors.length ? ": " + errors.join("; ") : ""));
  console.log("нет записи для:", JSON.stringify(await page.evaluate(() => [...window.__missing])));
  await browser.close();
  console.log(failed ? `ПРОВАЛЕНО: ${failed}` : "всё прошло");
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
