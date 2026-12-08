// «Кривая» детская обводка по прописи — для калибровки и тестов букв. Подключается в страницу игры.
// Модель пальца: плавное виляние (две синусоиды), мелкая дрожь, недотянул/перетянул концы,
// иногда оторвал палец посреди штриха, повёл штрих задом наперёд или поменял два штриха местами.
// Без контура (free) — ещё сдвиг, другой размер и наклон всей буквы.
(function () {
  function rng(seed) { return function () { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  // ch — какую букву рисует ребёнок; amp — сила виляния в единицах прописи (высота буквы 100)
  function kidInk(ch, amp, seed, free) {
    const r = rng(seed), G = ltGlyph(ch), u = (a, b) => a + (b - a) * r();
    let strokes = G.st.map((s) => s.pts.slice());
    strokes = strokes.map((pts) => {
      if (pts.length < 4) return pts;
      const n = pts.length, a = Math.floor(n * u(0, 0.08)), b = n - Math.floor(n * u(0, 0.12));
      const f1 = u(0.6, 1.6), f2 = u(2, 4), p1 = u(0, 6.28), p2 = u(0, 6.28), q1 = u(0, 6.28), q2 = u(0, 6.28);
      return pts.slice(a, Math.max(a + 2, b)).map(([x, y], i, arr) => {
        const t = i / arr.length;
        return [x + amp * (Math.sin(6.28 * f1 * t + p1) * 0.75 + Math.sin(6.28 * f2 * t + p2) * 0.25) + u(-1.5, 1.5),
                y + amp * (Math.sin(6.28 * f1 * t + q1) * 0.75 + Math.sin(6.28 * f2 * t + q2) * 0.25) + u(-1.5, 1.5)];
      });
    });
    if (r() < 0.2) { const k = Math.floor(r() * strokes.length); strokes[k] = strokes[k].slice().reverse(); }
    if (strokes.length > 2 && r() < 0.15) { const k = Math.floor(r() * (strokes.length - 1)); [strokes[k], strokes[k + 1]] = [strokes[k + 1], strokes[k]]; }
    const out = [];
    strokes.forEach((pts) => { if (pts.length > 12 && r() < 0.3) { const m = Math.floor(pts.length * u(0.3, 0.7)); out.push(pts.slice(0, m), pts.slice(m + 2)); } else out.push(pts); });
    if (!free) return out;
    const sx = u(0.7, 1.3), sy = sx * u(0.85, 1.15), rot = u(-0.14, 0.14), dx = u(-25, 25), dy = u(-15, 15);
    const cx = (G.box[0] + G.box[2]) / 2, cy = 50, c = Math.cos(rot), s = Math.sin(rot);
    return out.map((pts) => pts.map(([x, y]) => { const X = (x - cx) * sx, Y = (y - cy) * sy; return [cx + X * c - Y * s + dx, cy + X * s + Y * c + dy]; }));
  }
  // каракули: случайное блуждание в рамке буквы
  function scribble(ch, seed) {
    const r = rng(seed), G = ltGlyph(ch), out = [];
    for (let k = 0; k < 3; k++) { let x = G.box[0] + r() * (G.box[2] - G.box[0]), y = r() * 100, a = r() * 6.28; const l = []; for (let i = 0; i < 70; i++) { a += (r() - 0.5) * 1.6; x += Math.cos(a) * 3; y += Math.sin(a) * 3; l.push([x, y]); } out.push(l); }
    return out;
  }
  // каракуля зигзагом по полосе контура: идёт по букве, но мечется поперёк штриха (её Pavel и нашёл 08.12)
  function zigzag(ch, amp, period, seed) {
    const r = rng(seed), G = ltGlyph(ch), out = [];
    G.st.forEach((s) => {
      if (s.dot) return;
      const pts = s.pts, l = [];
      for (let i = 0; i < pts.length; i++) {
        const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        const nx = -(b[1] - a[1]) / d, ny = (b[0] - a[0]) / d, w = Math.sin((i / period) * Math.PI) * amp * (0.7 + 0.3 * r());
        l.push([pts[i][0] + nx * w, pts[i][1] + ny * w]);
      }
      out.push(l);
    });
    return out;
  }
  // штриховка всей рамки буквы
  function hatch(ch, step) {
    const G = ltGlyph(ch), out = [];
    for (let y = G.box[1]; y <= G.box[3]; y += step) out.push([[G.box[0] - 4, y], [G.box[2] + 4, y]]);
    return out;
  }
  window.__kid = { kidInk, scribble, zigzag, hatch, rng };
})();
