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
})();
