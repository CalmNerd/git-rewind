// A sixth field kind for the study's FieldArt: "stars". Four-point stars drawn as soft intensity fields, so the
// theme ramp turns each into nested star-shaped bands, like the rings and blobs. Used on the pages that count stars.
// It follows the study's rules: art in the top band, the bottom third and the corners; y 300 to 600 stays ground.
(function () {
  const W26 = window.W26;
  if (!W26 || !W26.fields) return;
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const smooth = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
  W26.fields.stars = function (o) {
    const stars = o.stars || [
      { x: 378, y: -20, r: 250, rot: 0.2, spin: 0.012, amp: 1, ph: 0 },       // big star leaning in from the top right
      { x: 30, y: 58, r: 110, rot: -0.3, spin: -0.02, amp: 0.85, ph: 1.7 },    // small one, top left
      { x: 30, y: 930, r: 330, rot: -0.12, spin: -0.01, amp: 1, ph: 0.9 },     // big star rising from the bottom left
      { x: 360, y: 800, r: 130, rot: 0.35, spin: 0.025, amp: 0.95, ph: 2.6 },  // medium, bottom right
    ];
    const pitch = o.pitch || 46, cycle = o.loop || 4.2;
    return function (X, Y, t) {
      let v = 0;
      for (const s of stars) {
        const a = s.rot + s.spin * t * TAU, c = Math.cos(a), n = Math.sin(a);
        const dx = X - s.x, dy = Y - s.y;
        const u = Math.abs(dx * c + dy * n) / s.r, w = Math.abs(-dx * n + dy * c) / s.r;
        // p = 0.5 norm: an astroid, the classic four-point star. Rounded a touch so the core is not a needle.
        const p = 0.62, d = Math.pow(Math.pow(u, p) + Math.pow(w, p), 1 / p) * 0.85 + Math.sqrt(u * u + w * w) * 0.15;
        if (d >= 1.25) continue;
        const twinkle = 0.86 + 0.14 * Math.sin(TAU * t / 3.1 + s.ph);
        const ripple = 0.82 + 0.18 * (0.5 + 0.5 * Math.cos(TAU * ((d * s.r) / pitch - t / cycle)));
        const f = Math.pow(1 - smooth(0, 1, d), 0.7) * 0.92 + 0.08 * (1 - smooth(0.9, 1.25, d));
        const val = s.amp * f * twinkle * ripple;
        if (val > v) v = val;
      }
      return clamp(v, 0, 1);
    };
  };
  // The same stars, set out differently, so the star-collection page doesn't repeat Greatest hits.
  W26.fields.starsAlt = function (o) {
    return W26.fields.stars(Object.assign({}, o, { stars: o.stars || [
      { x: 20, y: -10, r: 260, rot: -0.25, spin: -0.012, amp: 1, ph: 0.4 },    // big star leaning in from the top left
      { x: 352, y: 140, r: 90, rot: 0.4, spin: 0.022, amp: 0.85, ph: 2.1 },    // small one, top right
      { x: 236, y: 960, r: 300, rot: 0.08, spin: 0.01, amp: 1, ph: 1.3 },      // big star rising from the bottom centre
      { x: 46, y: 730, r: 88, rot: -0.4, spin: -0.03, amp: 0.9, ph: 3.0 },     // small, bottom left
      { x: 372, y: 690, r: 58, rot: 0.6, spin: 0.035, amp: 0.8, ph: 0.2 },     // tiny, bottom right
    ] }));
  };
  // "code": the shapes of code, drawn as soft banded glyphs. A "</" leans in from the top, a ">" points out of
  // the bottom right and a cursor block blinks bottom left. Used on the Programming DNA page.
  W26.fields.code = function (o) {
    const seg = (px, py, ax, ay, bx, by) => {
      const vx = bx - ax, vy = by - ay, h = clamp(((px - ax) * vx + (py - ay) * vy) / (vx * vx + vy * vy), 0, 1);
      return Math.hypot(px - ax - vx * h, py - ay - vy * h);
    };
    const glyphs = o.glyphs || [
      { w: 36, amp: 1, ph: 0, dx: 0.6, lines: [[34, 64, 156, -40], [34, 64, 136, 146]] },         // "<", top left
      { w: 34, amp: 0.9, ph: 1.9, dx: -0.5, lines: [[292, 150, 356, -40]] },                       // "/", top right
      { w: 56, amp: 1, ph: 0.8, dx: -0.7, lines: [[372, 790, 214, 672], [372, 790, 214, 910]] },  // ">", bottom right
    ];
    const cursor = o.cursor || { x: 70, y: 800, hw: 44, hh: 14, w: 40 };
    const pitch = o.pitch || 38, cycle = o.loop || 4.4;
    return function (X, Y, t) {
      let v = 0;
      const band = (d, w, amp, ph) => {
        if (d >= w * 1.3) return 0;
        const r = d / w;
        const ripple = 0.82 + 0.18 * (0.5 + 0.5 * Math.cos(TAU * (d / pitch - t / cycle - ph / TAU)));
        const f = Math.pow(1 - smooth(0, 1, r), 0.7) * 0.92 + 0.08 * (1 - smooth(0.9, 1.3, r));
        return amp * f * ripple * (0.88 + 0.12 * Math.sin(TAU * t / 3.3 + ph));
      };
      for (const g of glyphs) {
        const sx = g.dx * 14 * Math.sin(TAU * t / 9 + g.ph);    // a slow drift, like code scrolling by
        let d = Infinity;
        for (const l of g.lines) d = Math.min(d, seg(X - sx, Y, l[0], l[1], l[2], l[3]));
        const val = band(d, g.w, g.amp, g.ph);
        if (val > v) v = val;
      }
      // The cursor: a rounded block that blinks softly.
      const qx = Math.max(Math.abs(X - cursor.x) - cursor.hw, 0), qy = Math.max(Math.abs(Y - cursor.y) - cursor.hh, 0);
      const blink = 0.55 + 0.45 * smooth(-0.3, 0.3, Math.sin(TAU * t / 1.6));
      const cv = band(Math.hypot(qx, qy), cursor.w, blink, 2.7);
      if (cv > v) v = cv;
      return clamp(v, 0, 1);
    };
  };
})();
