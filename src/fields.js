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
  // "satin": soft diagonal folds of light, like fabric catching a lamp. No shapes, only light and shadow. Only in
  // the top band and the bottom third; the middle fades to ground so the list stays easy to read.
  W26.fields.satin = function (o) {
    const ang = o.angle != null ? o.angle : -0.62;                // folds rise to the right
    const ca = Math.cos(ang), sa = Math.sin(ang);
    const cycle = o.loop || 9;
    const folds = o.folds || [
      { k: 0.022, amp: 0.5, sp: 0.06, ph: 0 },
      { k: 0.043, amp: 0.32, sp: -0.09, ph: 1.3 },
      { k: 0.083, amp: 0.18, sp: 0.13, ph: 2.2 },
    ];
    return function (X, Y, t) {
      const u = X * -sa + Y * ca;                                  // across the folds
      const w = X * ca + Y * sa;                                   // along the folds
      const warp = 14 * Math.sin(w * 0.008 + TAU * t / cycle) + 8 * Math.sin(w * 0.017 - TAU * t / (cycle * 0.7) + 1.1);
      let f = 0, n = 0;
      for (const d of folds) {
        const s = 0.5 + 0.5 * Math.sin((u + warp) * d.k + TAU * d.sp * t + d.ph);
        f += d.amp * Math.pow(s, 2.2); n += d.amp;             // a sharper sheen on each crest, wide soft troughs
      }
      f /= n;
      // Light falls from the top right; the middle of the page stays near ground.
      const lit = 0.55 + 0.45 * smooth(-300, 420, X - Y * 0.35 + 140);
      const mid = 1 - 0.96 * smooth(120, 240, Y) * (1 - smooth(650, 760, Y));   // near ground behind the list
      // Kept low on the ramp: deep indigo troughs and violet crests, the satin look, never the bright end.
      return clamp(f * lit * mid * (o.gain || 0.5), 0, 1);
    };
  };
})();
