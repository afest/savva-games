// Считает объём текста для озвучки: все фразы, которые игра произносит.
const { chromium } = require("D:/repos/_screenshot-tool/node_modules/playwright");
const path = require("path");
const base = "file:///" + path.resolve(__dirname, "../index.html").replace(/\\/g, "/");
(async () => {
  const b = await chromium.launch({ headless: true });
  const p = await (await b.newContext()).newPage();
  await p.goto(base);
  const r = await p.evaluate(() => {
    const per = {}, common = new Set();
    for (const vid of ORDER) {
      const V = VEH[vid], s = new Set();
      V.facts.forEach((t) => s.add(t));
      V.acts.forEach((a) => s.add(a.done));
      V.parts.forEach((x) => s.add(x.name));
      s.add(`Собери ${V.acc}! Перетащи детали на тёмные места.`);
      s.add(`Ты собрал ${V.acc}!`);
      s.add(V.wordSay || `Собери слово «${V.word.toLowerCase()}»!`);
      s.add(V.word.toLowerCase() + "!");
      s.add(`Ты всё знаешь про ${V.acc}!`);
      s.add(`Нажми на стрелку, соберём ${V.acc}!`);
      V.quiz.forEach((q) => { s.add(q.q); s.add(q.yes); q.opts.forEach((o) => s.add(o.t)); });
      if (V.count) { s.add(`Пассажиры ждут ${vid === "bus" ? "автобус" : "такси"}. Нажимай на каждого, и они сядут. Считай вместе со мной!`); s.add(`Сколько человек ${V.count.where}?`); }
      per[vid] = [...s];
    }
    COLORS.forEach((c) => common.add(c[1]));
    ["Один!", "Два!", "Три!", "Четыре!", "Пять!", "Шесть!", "Правильно! Поехали!", "Ура!", "Ура! Картинка собрана!", "Молодец, Савва!", "Привет, Савва! Выбери машину!", "Выбери машину!",
     "Нажми на машину ещё раз!", "А теперь нажми на оранжевую стрелку!", "Раскрась машину! Выбери цвет и нажми на машину.", "Теперь нажми на зелёную галочку!",
     "Собери картинку! Перетащи кусочки в рамку.", "Возьми этот кусочек. Где он в картинке?", "Куда поставим?", "Нет, попробуй ещё!", "Не-а! Подумай ещё.", "Нет, давай посчитаем ещё раз!",
     "Получилось слово:", "Найди этот звук!", "или"].forEach((t) => common.add(t));
    // звуки букв: по одному клипу на каждую букву, что встречается в словах
    const letters = new Set(ORDER.map((v) => VEH[v].word).join(""));
    const sum = (a) => a.reduce((n, t) => n + t.length, 0);
    const out = { perVehicle: {}, common: sum([...common]), commonN: common.size, letters: letters.size };
    for (const v in per) out.perVehicle[v] = { chars: sum(per[v]), clips: per[v].length };
    out.total = Object.values(out.perVehicle).reduce((n, x) => n + x.chars, 0) + out.common + letters.size * 4;
    out.clips = Object.values(out.perVehicle).reduce((n, x) => n + x.clips, 0) + common.size + letters.size;
    return out;
  });
  console.log(JSON.stringify(r, null, 1));
  await b.close();
})();
