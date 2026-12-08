// Выгружает каталог фраз игры в audio/фразы.json: {id: "текст с тегами"} + audio/фразы-текст.json: {id: "текст"}.
// id считается той же функцией hid(), что и в игре, — запись найдётся по тексту.
const { chromium } = require("D:/repos/_screenshot-tool/node_modules/playwright");
const fs = require("fs");
const path = require("path");
const root = path.resolve(__dirname, "..");
(async () => {
  const b = await chromium.launch({ headless: true });
  const p = await (await b.newContext()).newPage();
  p.on("pageerror", (e) => console.log("pageerror:", e.message));
  await p.goto("file:///" + path.join(root, "index.html").replace(/\\/g, "/"));
  const list = await p.evaluate(() => allPhrases().filter((x) => x.v !== "@letter").map((x) => ({ id: hid(x.t), t: x.t, v: x.v })));
  await b.close();
  const voice = {}, text = {};
  for (const x of list) { if (voice[x.id] && text[x.id] !== x.t) throw new Error("коллизия id " + x.id); voice[x.id] = x.v; text[x.id] = x.t; }
  fs.mkdirSync(path.join(root, "audio"), { recursive: true });
  fs.writeFileSync(path.join(root, "audio", "фразы.json"), JSON.stringify(voice, null, 1));
  fs.writeFileSync(path.join(root, "audio", "фразы-текст.json"), JSON.stringify(text, null, 1));
  const chars = Object.values(voice).reduce((n, v) => n + v.length, 0);
  console.log("фраз:", list.length, "знаков с тегами:", chars);
})();
