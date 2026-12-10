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
  // "helix": a double strand twisting across the top band and the bottom third, for the Programming DNA page.
  // Each strand swells as it turns toward you and thins as it turns away, so the bands read as a 3D twist.
  W26.fields.helix = function (o) {
    const bands = o.bands || [
      { y: 34, tilt: -0.12, amp: 48, k: 0.0185, w: 36, speed: 0.07, ph: 0 },     // top band, above the title
      { y: 800, tilt: 0.16, amp: 70, k: 0.0165, w: 50, speed: -0.06, ph: 1.4 },  // below the list, falling to the right
    ];
    const pitch = o.pitch || 40, cycle = o.loop || 4.6;
    return function (X, Y, t) {
      let v = 0;
      for (const b of bands) {
        const cy = b.y + (X - 201) * b.tilt;
        for (const side of [0, Math.PI]) {
          const a = X * b.k + TAU * b.speed * t + b.ph + side;
          const sy = cy + b.amp * Math.sin(a);
          const slope = b.tilt + b.amp * b.k * Math.cos(a);
          const d = Math.abs(Y - sy) / Math.sqrt(1 + slope * slope);
          const depth = 0.5 + 0.5 * Math.cos(a);                 // 1 in front, 0 behind
          const w = b.w * (0.55 + 0.45 * depth);
          if (d >= w * 1.3) continue;
          const r = d / w;
          const ripple = 0.84 + 0.16 * (0.5 + 0.5 * Math.cos(TAU * (d / pitch - t / cycle)));
          const f = Math.pow(1 - smooth(0, 1, r), 0.7) * 0.92 + 0.08 * (1 - smooth(0.9, 1.3, r));
          const val = (0.62 + 0.38 * depth) * f * ripple;
          if (val > v) v = val;
        }
      }
      return clamp(v, 0, 1);
    };
  };
})();
