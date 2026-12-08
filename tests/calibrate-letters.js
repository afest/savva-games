// Калибровка проверки «похоже» для букв: прогоняет кривые обводки (tests/letter-noise.js) через scoreInk игры
// и печатает, сколько своих букв проходит и сколько чужих проскакивает — при текущих порогах и по сетке порогов.
// node tests/calibrate-letters.js <index.html> [out.json] [страница-с-примерами.html]
const { chromium } = require("D:/repos/_screenshot-tool/node_modules/playwright");
const path = require("path");
const fs = require("fs");
const URL = "file:///" + path.resolve(process.argv[2]).replace(/\\/g, "/");
const OUTJ = process.argv[3], OUTH = process.argv[4];
const AMPS = [3, 6, 9, 12, 16], TRIALS = 10;

(async () => {
  const b = await chromium.launch({ headless: true });
  const p = await (await b.newContext()).newPage();
  p.on("pageerror", (e) => console.log("pageerror:", e.message));
  await p.goto(URL);
  await p.addScriptTag({ path: path.join(__dirname, "letter-noise.js") });
  const data = await p.evaluate(({ AMPS, TRIALS }) => {
    const K = window.__kid, rows = [];
    const rec = (kind, target, drawn, amp, mode, sc) => rows.push({ kind, target, drawn, amp, mode, score: +sc.score.toFixed(3), cover: +sc.cover.toFixed(3), minPer: +Math.min(...sc.per).toFixed(3), prec: +sc.prec.toFixed(3), along: +sc.along.toFixed(3), order: sc.order.ok ? 1 : 0, pass: sc.pass ? 1 : 0 });
    let seed = 1;
    for (const ch of ALPHABET) {
      const G = ltGlyph(ch);
      for (const amp of AMPS) for (let t = 0; t < TRIALS; t++) {
        rec("own", ch, ch, amp, "trace", scoreInk(G, K.kidInk(ch, amp, seed++, false), false));
        rec("own", ch, ch, amp, "free", scoreInk(G, K.kidInk(ch, amp, seed++, true), true));
      }
      for (const other of ALPHABET) if (other !== ch) for (let t = 0; t < 2; t++) {
        rec("foreign", ch, other, 6, "trace", scoreInk(G, K.kidInk(other, 6, seed++, false), false));
        rec("foreign", ch, other, 6, "free", scoreInk(G, K.kidInk(other, 6, seed++, true), true));
      }
      for (let t = 0; t < 4; t++) { const ink = K.scribble(ch, seed++); rec("scribble", ch, "~", 0, "trace", scoreInk(G, ink, false)); rec("scribble", ch, "~", 0, "free", scoreInk(G, ink, true)); }
      for (const stp of [6, 10]) { const ink = K.hatch(ch, stp); rec("scribble", ch, "#", 0, "trace", scoreInk(G, ink, false)); rec("scribble", ch, "#", 0, "free", scoreInk(G, ink, true)); }
      for (const za of [9, 12, 16]) for (const per of [2, 3, 5]) { const ink = K.zigzag(ch, za, per, seed++); rec("zigzag", ch, "z", za, "trace", scoreInk(G, ink, false)); rec("zigzag", ch, "z", za, "free", scoreInk(G, ink, true)); }
    }
    // примеры для страницы: буквы машин, без контура, по уровням дрожи + чужие буквы вместо них
    const ex = [];
    const thumb = (target, ink, sc) => ({ target, ink: ink.map((l) => l.map(([x, y]) => [+x.toFixed(1), +y.toFixed(1)])), pass: sc.pass, score: Math.round(sc.score * 100), stars: sc.stars, d: ltGlyph(target).st.map((s) => s.d) });
    const FOREIGN = { "С": "ОТНЕЗЭ", "П": "НГИТОЛ", "Э": "СОЗЕТВ", "Т": "ГПУЛСЖ", "А": "ЛДХМОН" };
    for (const ch of "СПЭТА") {
      const row = { ch, amps: {}, foreign: [] };
      for (const amp of AMPS) { row.amps[amp] = []; for (let t = 0; t < 6; t++) { const ink = K.kidInk(ch, amp, 9000 + seed++, true); row.amps[amp].push(thumb(ch, ink, scoreInk(ltGlyph(ch), ink, true))); } }
      for (const o of FOREIGN[ch]) { const ink = K.kidInk(o, 6, 9000 + seed++, true); const x = thumb(ch, ink, scoreInk(ltGlyph(ch), ink, true)); x.drawn = o; row.foreign.push(x); }
      row.zig = [[9, 2], [9, 4], [12, 3], [12, 5], [16, 3], [6, 3]].map(([za, per]) => { const ink = K.zigzag(ch, za, per, 9000 + seed++); const x = thumb(ch, ink, scoreInk(ltGlyph(ch), ink, false)); x.za = za; return x; });
      ex.push(row);
    }
    return { rows, ex, pass: LT_PASS, R: LT.R, R2: LT.R2 };
  }, { AMPS, TRIALS });
  await b.close();
  const rows = data.rows;
  if (OUTJ) fs.writeFileSync(OUTJ, JSON.stringify(data));
  const pct = (a) => (a.length ? Math.round((100 * a.filter((r) => r.pass).length) / a.length) : 0) + "%";
  console.log("пороги:", JSON.stringify(data.pass), "R", data.R, "R2", data.R2);
  for (const mode of ["trace", "free"]) {
    console.log(`\n${mode === "trace" ? "по контуру" : "сам, без контура"}:`);
    for (const amp of AMPS) console.log(`  своя буква, дрожь ±${amp}: проходит ${pct(rows.filter((r) => r.kind === "own" && r.mode === mode && r.amp === amp))}`);
    console.log(`  чужая буква: проскакивает ${pct(rows.filter((r) => r.kind === "foreign" && r.mode === mode))}`);
    console.log(`  каракули и штриховка: проскакивают ${pct(rows.filter((r) => r.kind === "scribble" && r.mode === mode))}`);
    console.log(`  каракуля зигзагом по контуру (±9…16): проскакивает ${pct(rows.filter((r) => r.kind === "zigzag" && r.mode === mode))}`);
  }
  const pairs = {};
  rows.filter((r) => r.kind === "foreign" && r.pass).forEach((r) => { const k = r.drawn + "→" + r.target; pairs[k] = (pairs[k] || 0) + 1; });
  console.log("\nчужие, что проскочили (нарисовал→ждали: раз из 4):", Object.entries(pairs).sort((a, b) => b[1] - a[1]).map(([k, v]) => k + ":" + v).join(" ") || "—");
  if (OUTH) fs.writeFileSync(OUTH, page(data, rows, pct));
  const ownFail = {};
  rows.filter((r) => r.kind === "own" && !r.pass && r.amp <= 9).forEach((r) => { ownFail[r.target] = (ownFail[r.target] || 0) + 1; });
  console.log("свои, что не прошли при дрожи ≤9:", Object.entries(ownFail).sort((a, b) => b[1] - a[1]).map(([k, v]) => k + ":" + v).join(" ") || "—");
})();

function page(data, rows, pct) {
  const svg = (x, big) => `<svg viewBox="-20 -24 ${ltW(x) + 40} 150" width="${big ? 120 : 92}" class="${x.pass ? "ok" : "no"}">${x.d.map((d) => `<path d="${d}" class="g"/>`).join("")}${x.ink.map((l) => `<polyline points="${l.map((p) => p.join(",")).join(" ")}" class="i"/>`).join("")}</svg>`;
  const st = (x) => `<span class="st">${"★".repeat(x.stars)}<i>${"★".repeat(5 - x.stars)}</i></span>`;
  const cell = (x) => `<figure>${svg(x)}<figcaption>${st(x)}</figcaption></figure>`;
  const ltW = (x) => Math.max(...x.d.join(" ").match(/-?\d+(\.\d+)?/g).map(Number).filter((v, i) => v < 200)) ;
  const tr = (mode) => AMPS.map((a) => `<tr><td>дрожь ±${a}</td><td>${pct(rows.filter((r) => r.kind === "own" && r.mode === mode && r.amp === a))}</td></tr>`).join("") +
    `<tr class="bad"><td>чужая буква</td><td>${pct(rows.filter((r) => r.kind === "foreign" && r.mode === mode))}</td></tr><tr class="bad"><td>каракули, штриховка</td><td>${pct(rows.filter((r) => r.kind === "scribble" && r.mode === mode))}</td></tr><tr class="bad"><td>зигзаг по контуру</td><td>${pct(rows.filter((r) => r.kind === "zigzag" && r.mode === mode))}</td></tr>`;
  return `<!DOCTYPE html><html lang="ru"><head><meta charset="utf-8"><title>Буквы: где порог «похоже»</title><style>
body{font:16px/1.45 system-ui,sans-serif;margin:40px auto;max-width:1180px;color:#2b2633;background:#FFF4DE}
h1{font-size:30px;margin:0 0 6px}h2{font-size:20px;margin:40px 0 10px}.lead{color:#6b6475;max-width:820px}
.sum{display:flex;gap:40px}table{border-collapse:collapse;background:#fff;border-radius:14px;overflow:hidden}td,th{padding:6px 14px;border-bottom:1px solid #eee;text-align:left}tr.bad td{color:#b23}
.row{display:flex;align-items:center;gap:6px;background:#fff;border-radius:14px;padding:6px 12px;margin:6px 0}.row>b{width:110px;font-weight:600;color:#6b6475}
figure{margin:0;text-align:center}.st{color:#FFC107;font-size:15px;letter-spacing:-1px}.st i{color:#E5DCCB;font-style:normal}figcaption{font-size:12px;color:#6b6475}
svg{overflow:visible}svg .g{fill:none;stroke:#EDE5D6;stroke-width:14;stroke-linecap:round;stroke-linejoin:round}svg .i{fill:none;stroke:#1E58C8;stroke-width:5;stroke-linecap:round;stroke-linejoin:round}
svg.no .i{stroke:#E53935}.letter{font-size:44px;font-weight:900;margin:0 12px 0 0;width:44px}
</style></head><body>
<h1>Буквы: где проходит порог «похоже»</h1>
<p class="lead">Рядом с буквой игра ставит от 1 до 5 звёзд и засчитывает букву от 2 звёзд; одна звезда — «Почти! Попробуй ещё раз!», и ребёнок сам стирает губкой. Звёзды — из похожести: 2★ от 65 из 100, 3★ от 73, 4★ от 81, 5★ от 88. Похожесть — произведение четырёх долей: сколько прописи пройдено линией пальца · сколько линии лежит рядом с прописью · насколько линия идёт вдоль штриха, а не поперёк · штраф, если линия длиннее ${data.pass.len} длин буквы. Если какой-то штрих пройден меньше чем на ${data.pass.strokeMin * 100}% — одна звезда. Порядок штрихов не проверяется. «Рядом» — ближе ${data.R} единиц при высоте буквы 100 (на iPad около 50 точек экрана, примерно толщина пальца). Каракуля зигзагом по контуру лежит рядом, но идёт поперёк — её отсекает «вдоль». Ниже — компьютерные «детские» обводки без контура (дрожь, недотянутые концы, оторванный палец, сдвиг и наклон) и каракули зигзагом по контуру. Серое — пропись, синее — засчитано (2–5 звёзд), красное — одна звезда.</p>
<div class="sum"><div><h2>По контуру</h2><table><tr><th>что рисует</th><th>проходит</th></tr>${tr("trace")}</table></div>
<div><h2>Сам, без контура</h2><table><tr><th>что рисует</th><th>проходит</th></tr>${tr("free")}</table></div></div>
${data.ex.map((r) => `<h2><span class="letter">${r.ch}</span> без контура</h2>${AMPS.map((a) => `<div class="row"><b>дрожь ±${a}</b>${r.amps[a].map(cell).join("")}</div>`).join("")}
<div class="row"><b>чужая буква</b>${r.foreign.map((x) => `<figure>${svg(x)}<figcaption>${x.drawn}: ${st(x)}</figcaption></figure>`).join("")}</div>
<div class="row"><b>зигзаг по контуру</b>${r.zig.map((x) => `<figure>${svg(x)}<figcaption>±${x.za}: ${st(x)}</figcaption></figure>`).join("")}</div>`).join("")}
</body></html>`;
}
