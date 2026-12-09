/* Wrapped '26 Study: behaviours. One classic script, no dependencies. Every number is a measurement from the
   recording (402 x 874 pt, 60 fps) unless a comment says otherwise. Markup classes live in bundle.css. */
(function () {
  'use strict';
  var NS = (window.W26 = window.W26 || {});
  var RM = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  var TAU = 6.283185307;

  /* ---------- helpers ---------- */
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function smooth(a, b, v) { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); }
  function each(list, fn) { for (var i = 0; i < list.length; i++) fn(list[i], i); }
  function all(root, sel) { return (root || document).querySelectorAll(sel); }
  function make(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function token(el, name, fallback) { var v = getComputedStyle(el).getPropertyValue(name).trim(); return v || fallback; }
  function rgbOf(str) {
    str = String(str).trim();
    if (str.charAt(0) === '#') {
      var h = str.slice(1); if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
      var n = parseInt(h.slice(0, 6), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    }
    var m = str.match(/[\d.]+/g) || [28, 28, 28]; return [+m[0], +m[1], +m[2]];
  }
  function bezier(x1, y1, x2, y2) {
    function A(a, b) { return 1 - 3 * b + 3 * a; } function B(a, b) { return 3 * b - 6 * a; } function C(a) { return 3 * a; }
    function calc(t, a, b) { return ((A(a, b) * t + B(a, b)) * t + C(a)) * t; }
    function slope(t, a, b) { return 3 * A(a, b) * t * t + 2 * B(a, b) * t + C(a); }
    return function (x) {
      if (x <= 0) return 0; if (x >= 1) return 1;
      var t = x;
      for (var i = 0; i < 8; i++) { var s = slope(t, x1, x2); if (!s) break; t -= (calc(t, x1, x2) - x) / s; }
      return calc(clamp(t, 0, 1), y1, y2);
    };
  }
  /* The same curves as the easing tokens, for anything driven from script. */
  NS.ease = {
    out: bezier(0.3, 0.95, 0.85, 1),
    inOut: bezier(0.65, 0, 0.35, 1),
    in: bezier(0.5, 0, 0.9, 0.4),
    push: bezier(0.24, 0.55, 0.37, 1),
    count: bezier(0.45, 0, 0.4, 1),
    sine: function (p) { return 0.5 - 0.5 * Math.cos(Math.PI * clamp(p, 0, 1)); }
  };
  /* rAF loop that ends itself when the element leaves the document. fps 0 = every frame. */
  function loop(el, fn, fps) {
    var raf = 0, stopped = false, last = -1e9, t0 = performance.now(), gap = fps ? 1000 / fps - 2 : 0;
    function tick(now) {
      if (stopped) return;
      if (!el.isConnected) { stopped = true; return; }
      if (el.closest && el.closest('.is-above, .is-below, [hidden]')) { raf = requestAnimationFrame(tick); return; }  /* git-rewind: idle off-screen pages */
      if (now - last >= gap) { var dt = Math.min(0.1, (now - last) / 1000); last = now; fn((now - t0) / 1000, dt); }
      raf = requestAnimationFrame(tick);
    }
    raf = requestAnimationFrame(tick);
    return { stop: function () { stopped = true; cancelAnimationFrame(raf); } };
  }

  /* ---------- icons (24 x 24 box, 2 pt round stroke) ---------- */
  var ICON = {
    back: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M16.3 2.4 6.7 12l9.6 9.6"/></svg>',
    down: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.2v17.4M5.2 13.9l6.8 6.8 6.8-6.8"/></svg>',
    sound: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.6 9.3h3.7l5.5-4.8v15l-5.5-4.8H2.6z"/><path d="M15.4 8.4a5 5 0 0 1 0 7.2M18.2 5.2a9.4 9.4 0 0 1 0 13.6"/></svg>',
    play: '<svg class="w26-ranklist__icon" viewBox="0 0 15 17.3" aria-hidden="true"><path d="M0 0l15 8.65L0 17.3z"/></svg>',
    hand: '<svg viewBox="0 0 46 41" aria-hidden="true"><path d="M13 3.5a3.5 3.5 0 0 1 7 0V17l12.6 2.3c3.4.6 5.6 3.8 5 7.2L36 35.8a6 6 0 0 1-5.900 5.200H19.500a8 8 0 0 1-6.200-3L4.200 26.800a3 3 0 0 1 4.300-4.100l4.500 3.800z"/></svg>'
  };
  NS.icons = ICON;

  /* ---------- the false-colour ramp ---------- */
  /* Field art is a soft intensity field (0 = untouched ground, 1 = hottest core) mapped through the page's
     ramp tokens. The canvas reads --ground and --ramp-1..8 from its own computed style, so the nearest
     data-theme ancestor decides the palette. */
  var STOPS = [0, 0.1, 0.24, 0.38, 0.48, 0.58, 0.72, 0.88, 1];
  var FALLBACK = ['#1c1c1c', '#2b234b', '#5138c7', '#6a82df', '#6ba584', '#568320', '#6f9b41', '#bdefe8', '#e3c976'];
  function rampColors(el) {
    var out = [token(el, '--ground', FALLBACK[0])];
    for (var i = 1; i <= 8; i++) out.push(token(el, '--ramp-' + i, FALLBACK[i]));
    return out;
  }
  function buildLut(el) {
    var cols = rampColors(el).map(rgbOf), lut = new Uint8ClampedArray(256 * 3);
    for (var i = 0; i < 256; i++) {
      var p = i / 255, k = 0;
      while (k < STOPS.length - 2 && p > STOPS[k + 1]) k++;
      var f = clamp((p - STOPS[k]) / (STOPS[k + 1] - STOPS[k]), 0, 1), a = cols[k], b = cols[k + 1];
      lut[i * 3] = a[0] + (b[0] - a[0]) * f; lut[i * 3 + 1] = a[1] + (b[1] - a[1]) * f; lut[i * 3 + 2] = a[2] + (b[2] - a[2]) * f;
    }
    return lut;
  }

  /* ---------- fields: X, Y in points on the 402 x 874 frame, t in seconds, returns 0..1 ---------- */
  var FIELDS = {
    /* Broadcast arcs: two mirrored fans of crescents, born near the middle, travelling out to the top and
       bottom edges. Pitch 68 pt, one slot per 5.4 s (about 12 pt/s); arcs widen and get hotter with distance;
       the text zone never lights. side: 'both' | 'top' | 'bottom'; tilt in radians leans the fan. */
    arcs: function (o) {
      var period = o.period || 0.078, curve = o.curve == null ? 0.67 : o.curve, cycle = o.loop || 5.4;
      var birth = o.birth == null ? 0.18 : o.birth, cx = o.cx == null ? 0.5 : o.cx, cy = o.cy == null ? 0.5 : o.cy;
      var side = o.side || 'both', ct = Math.cos(o.tilt || 0), st = Math.sin(o.tilt || 0), gain = o.gain || 1, hot = o.hot || 0.32, spread = o.spread || 1;
      return function (X, Y, t) {
        var x0 = X / 402 - cx, y0 = (Y / 874 - cy) * 2.174;
        var x = x0 * ct - y0 * st, y = (x0 * st + y0 * ct) / 2.174;
        if ((side === 'bottom' && y < 0) || (side === 'top' && y > 0)) return 0;
        var d = Math.abs(y), v = d + curve * x * x;
        if (v < birth) return 0;
        var half = (1.2 * v - 0.13) * spread;
        var lobe = 1 - smooth(half * 0.55, half * 1.1, Math.abs(x));
        var heat = smooth(birth, birth + hot, v);
        var wave = 0.5 + 0.5 * Math.cos(TAU * (v / period - t / cycle));
        var haze = smooth(0.43, 0.52, d) * 0.3;
        return clamp(gain * Math.max(lobe * heat * (0.1 + 0.9 * wave * (0.3 + 0.62 * heat)), haze * (0.6 + 0.4 * wave)), 0, 1);
      };
    },
    /* Spectral rings: broad ring bands and soft discs that sweep through the corners, each cross-section
       running the whole ramp. Ripples travel at 24 pt/s on a 72 pt pitch (3.0 s loop). o.shapes overrides:
       {x, y, r, w, fill (disc instead of ring), ripple 0..1, amp}. */
    rings: function (o) {
      var shapes = o.shapes || [
        { x: 40, y: -650, r: 850, w: 105, ripple: 0.1, amp: 1 },
        { x: 480, y: 990, r: 400, w: 70, fill: true, ripple: 0.16, amp: 1 },
        { x: -40, y: 900, r: 120, w: 90, fill: true, ripple: 0, amp: 0.2 },
        { x: 200, y: -120, r: 110, w: 90, fill: true, ripple: 0, amp: 0.2 }
      ];
      var pitch = o.pitch || 72, speed = o.speed == null ? 24 : o.speed;
      return function (X, Y, t) {
        var v = 0;
        for (var i = 0; i < shapes.length; i++) {
          var s = shapes[i], dx = X - s.x, dy = Y - s.y, d = Math.sqrt(dx * dx + dy * dy), u = (d - s.r) / s.w, a;
          if (s.fill) a = 0.86 * (1 - smooth(-1, 0, u)) + 0.14 * (1 - smooth(-2.2, -1, u)); else { var au = u < 0 ? -u : u; if (au > 1) continue; a = 0.86 * (1 - smooth(0.5, 1, au)) + 0.14 * Math.exp(-u * u * 14); }
          if (s.ripple) a *= 1 - s.ripple + s.ripple * (0.5 + 0.5 * Math.cos(TAU * ((d - speed * t) / pitch)));
          a *= s.amp == null ? 1 : s.amp;
          if (a > v) v = a;
        }
        return v;
      };
    },
    /* Liquid blobs: nested iso-contour "eyes" strung along diagonal bands in two opposite corners. They
       undulate at 5 pt/s or less and reverse every 4.6 s. o.shapes overrides: {x, y, rx, ry, rot, amp}. */
    blobs: function (o) {
      var shapes = o.shapes || [
        { x: 20, y: 185, rx: 300, ry: 135, rot: -0.44, amp: 1.05 }, { x: 205, y: 70, rx: 300, ry: 115, rot: -0.38, amp: 0.9 },
        { x: 385, y: -10, rx: 260, ry: 110, rot: -0.3, amp: 0.8 },
        { x: 10, y: 665, rx: 300, ry: 120, rot: 0.42, amp: 0.85 }, { x: 185, y: 775, rx: 340, ry: 135, rot: 0.46, amp: 1.1 },
        { x: 360, y: 868, rx: 300, ry: 130, rot: 0.3, amp: 1 }, { x: -10, y: 890, rx: 220, ry: 160, rot: 0, amp: 0.4 }
      ];
      var pre = shapes.map(function (s, i) { return { s: s, c: Math.cos(s.rot || 0), n: Math.sin(s.rot || 0), ph: i * 1.9 }; });
      return function (X, Y, t) {
        var v = 0, w = TAU * t / 9.2, wx = 20 * Math.sin(Y / 64 + w * 0.5), wy = 16 * Math.sin(X / 52 - w * 0.4);
        X += wx; Y += wy;
        for (var i = 0; i < pre.length; i++) {
          var p = pre[i], s = p.s, ox = 7 * Math.sin(w + p.ph), oy = 5 * Math.cos(w * 0.8 + p.ph);
          var dx = X - s.x - ox * p.c + oy * p.n, dy = Y - s.y - ox * p.n - oy * p.c;
          var u = (dx * p.c + dy * p.n) / s.rx, q = (-dx * p.n + dy * p.c) / s.ry, e = u * u + q * q;
          if (e < 1) { var a = s.amp * (1 - Math.sqrt(e)); v += a * a * a; }
        }
        v = Math.pow(v, 0.3333); if (v > 1) v = 1; return v * v * (3 - 2 * v);
      };
    },
    /* Portal surround: colour bands that follow a tall capsule and fade outwards; a slow wave runs down both sides. */
    portal: function (o) {
      var L = 46.3, T = 140.7, W = 315.2, H = 607.3, r = W / 2, cx = L + r, cy = T + H / 2, hh = H / 2 - r;
      return function (X, Y, t) {
        var qx = Math.abs(X - cx), qy = Math.max(Math.abs(Y - cy) - hh, 0), d = Math.sqrt(qx * qx + qy * qy) - r;
        if (d < 0) return 0;
        var wave = 0.5 + 0.5 * Math.cos(TAU * (Y / 874 * 0.9 - t / 4.4));
        return clamp(smooth(0, 10, d) * (1 - smooth(18, 150, d)) * (0.5 + 0.34 * wave + 0.16 * Math.cos(d / 22)), 0, 1);
      };
    }
  };
  /* Fingers: leaning lobes that rise out of the bottom edge side by side, taller toward the right. */
  FIELDS.fan = function (o) {
    var pitch = o.pitch || 112, lean = o.lean == null ? 0.5 : o.lean, cycle = o.loop || 5.4, top = o.top || 690, depth = o.depth || 175;
    return function (X, Y, t) {
      var h = (Y - (top - 0.17 * X)) / depth; if (h <= 0) return 0; if (h > 1) h = 1;
      var u = X + lean * (874 - Y), stripe = 0.5 + 0.5 * Math.cos(TAU * (u / pitch - t / cycle));
      var v = Math.pow(h, 0.8) * (0.16 + 0.84 * stripe) - (1 - stripe) * 0.25 * (1 - h);
      return v < 0 ? 0 : v > 1 ? 1 : v;
    };
  };
  NS.fields = FIELDS;

  /* FieldArt(canvas, {kind, res, time, animate, ...field options}) */
  NS.FieldArt = function (canvas, opts) {
    opts = opts || {};
    var extra = canvas.getAttribute('data-opts');
    if (extra) { try { var parsed = JSON.parse(extra); for (var k in parsed) if (opts[k] == null) opts[k] = parsed[k]; } catch (e) {} }
    var kind = opts.kind || canvas.getAttribute('data-kind') || canvas.getAttribute('data-w26-field') || 'arcs';
    var w = opts.res || 100, h = Math.round(w * 874 / 402), ctx = canvas.getContext('2d'), img, lut, field, theme = '';
    canvas.width = w; canvas.height = h; img = ctx.createImageData(w, h);
    function setup() { lut = buildLut(canvas); field = (FIELDS[kind] || FIELDS.arcs)(opts); theme = rampColors(canvas).join(); }
    function draw(t) {
      var d = img.data, i = 0, sx = 402 / w, sy = 874 / h;
      for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
        var s = field((x + 0.5) * sx, (y + 0.5) * sy, t), k = (s <= 0 ? 0 : s >= 1 ? 255 : (s * 255) | 0) * 3;
        d[i++] = lut[k]; d[i++] = lut[k + 1]; d[i++] = lut[k + 2]; d[i++] = 255;
      }
      ctx.putImageData(img, 0, 0);
    }
    setup(); var base = opts.time || 0, n = 0; draw(base);
    var run = (!RM && opts.animate !== false) ? loop(canvas, function (t) {
      if (++n % 20 === 0 && rampColors(canvas).join() !== theme) setup();     /* follow a theme change */
      draw(base + t);
    }, 30) : null;
    return { stop: function () { if (run) run.stop(); }, redraw: function () { setup(); draw(base); },
      set: function (next) { for (var key in next) opts[key] = next[key]; kind = opts.kind || kind; setup(); draw(base); } };
  };

  /* Grain(el): monochrome film grain, 0.7 pt, re-randomised 12 times a second. Sits above art with
     mix-blend-mode overlay, so it is strong on colour and faint on the ground, like the source. */
  var grainUrl = null;
  NS.Grain = function (el) {
    if (!grainUrl) {
      var c = make('canvas'); c.width = c.height = 128;
      var g = c.getContext('2d'), im = g.createImageData(128, 128);
      for (var i = 0; i < im.data.length; i += 4) {
        var v = 128 + (Math.random() + Math.random() + Math.random() - 1.5) * 13;
        im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = 255;
      }
      g.putImageData(im, 0, 0); grainUrl = c.toDataURL('image/png');
    }
    el.style.backgroundImage = 'url(' + grainUrl + ')';
    var run = RM ? null : loop(el, function () { el.style.backgroundPosition = ((Math.random() * 90) | 0) + 'px ' + ((Math.random() * 90) | 0) + 'px'; }, 12);
    return { stop: function () { if (run) run.stop(); } };
  };

  /* Streaks(canvas, {count}): comet streaks flying out of a vanishing point at (201, 446). Rounded head at the
     outer end, tapering to a point; length is about the tail radius; width 7.5% of the head radius. At rest they
     creep at 20 to 30 pt/s. warp(true) ramps up as t squared over 1.1 s; warp(false) stops in 200 ms. */
  NS.Streaks = function (canvas, opts) {
    opts = opts || {};
    var ctx = canvas.getContext('2d'), dpr = Math.min(window.devicePixelRatio || 1, 2), W = 402, H = 874;
    canvas.width = W * dpr; canvas.height = H * dpr;
    var vx = opts.cx == null ? 201 : opts.cx, vy = opts.cy == null ? 446 : opts.cy, n = opts.count || 26, parts = [], cols;
    var speed = 0.025, from = 0.025, target = 0.025, since = 0, ramp = 0.2, key = '';
    function colours() { var c = rampColors(canvas); key = c.join(); cols = [c[1], c[2], c[3], c[5], c[7]]; }
    function spawn(p, fresh) { p.a = Math.random() * TAU; p.r = fresh ? 30 + Math.random() * 620 : 14 + Math.random() * 30; p.w = 0.7 + Math.random() * 0.7; p.k = 0.75 + Math.random() * 0.5; return p; }
    function drop(a, tail, head, half, col) {
      var c = Math.cos(a), s = Math.sin(a), hx = vx + c * (head - half), hy = vy + s * (head - half);
      ctx.beginPath(); ctx.moveTo(vx + c * tail, vy + s * tail);
      ctx.lineTo(hx - s * half, hy + c * half); ctx.arc(hx, hy, half, a + Math.PI / 2, a - Math.PI / 2, true); ctx.closePath();
      ctx.fillStyle = col; ctx.fill();
    }
    function frame(t, dt) {
      if (rampColors(canvas).join() !== key) colours();
      since += dt;
      var p = clamp(since / ramp, 0, 1);
      speed = from + (target - from) * (target > from ? p * p : 1 - (1 - p) * (1 - p));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
      for (var i = 0; i < parts.length; i++) {
        var q = parts[i];
        q.r *= Math.exp(4.1 * speed * q.k * dt);
        if (q.r > 1150) spawn(q, false);
        var head = q.r, tail = head * 0.5, half = head * 0.0375 * q.w, len = head - tail;
        ctx.globalAlpha = clamp((head - 16) / 60, 0, 1);
        for (var j = 0; j < cols.length; j++) {
          var f = 1 - j * 0.19;
          drop(q.a, head - len * f, head - (1 - f) * half * 1.4, half * f, cols[j]);
        }
      }
      ctx.globalAlpha = 1;
    }
    colours(); for (var i = 0; i < n; i++) parts.push(spawn({}, true));
    frame(0, 0);
    var run = RM ? null : loop(canvas, frame, 0);
    return {
      warp: function (on) { from = speed; target = on ? 1 : 0.025; since = 0; ramp = on ? 1.1 : 0.2; },
      stop: function () { if (run) run.stop(); }
    };
  };

  /* ---------- Reveal: the entrance grammar ---------- */
  /* Children carrying data-reveal enter in DOM order. rise | title | scale | tile | slide | pop step 100 ms apart;
     fade (body copy, data) starts 800 ms after the first element. data-delay overrides, in ms. */
  NS.Reveal = function (root, opts) {
    opts = opts || {};
    var items = all(root, '[data-reveal]'), gap = opts.stagger == null ? 100 : opts.stagger, base = opts.delay || 0, i = 0, j = 0;
    each(items, function (el) {
      var own = el.getAttribute('data-delay'), kind = el.getAttribute('data-reveal'), d;
      if (own != null && own !== '') d = +own; else if (kind === 'fade') d = 800 + (j++) * gap; else d = (i++) * gap;
      el.classList.remove('is-in'); el.style.transitionDelay = '0ms'; void el.offsetWidth;
      el.style.transitionDelay = (RM ? 0 : base + d) + 'ms';
      el.classList.add('is-in');
    });
    return items.length;
  };
  NS.Reveal.reset = function (root) { each(all(root, '[data-reveal]'), function (el) { el.style.transitionDelay = '0ms'; el.classList.remove('is-in'); }); };

  /* ---------- Timer: the per-page line that gates the controls ---------- */
  /* Fills linearly for data-duration ms (0.8 to 7.5 s in the source, set to end on the page's last beat), collapses
     in 110 ms, then lets the control row in. It never advances the page. */
  NS.Timer = function (el, opts) {
    opts = opts || {};
    var fill = el.querySelector('.w26-timer__fill') || el.appendChild(make('span', 'w26-timer__fill'));
    var story = el.closest('.w26-story'), controls = story && story.querySelector('.w26-controls');
    var dur = opts.duration || +el.getAttribute('data-duration') || 4000, to = 0;
    el.classList.remove('is-done'); if (controls) controls.classList.remove('is-in');
    var anim = fill.animate([{ width: '0%' }, { width: '100%' }], { duration: RM ? 1 : dur, easing: 'linear', fill: 'forwards' });
    anim.onfinish = function () {
      el.classList.add('is-done');
      to = setTimeout(function () { if (controls) controls.classList.add('is-in'); if (opts.onDone) opts.onDone(); }, 110);
    };
    return { stop: function () { anim.onfinish = null; anim.cancel(); clearTimeout(to); } };
  };

  /* ---------- CountUp ---------- */
  /* CountUp(el, {to, duration, stages, tiers, format, onDone})
     One stage: 0 to `to` in 1950 ms on cubic-bezier(0.45, 0, 0.4, 1), whole numbers only.
     stages: [{at, to, dur, ease}] in ms, each starting on its own clock tick with a plateau between.
     tiers: [{at, label, color | theme}] recolour the block (.w26-count) and swap its [data-count-label]. */
  NS.CountUp = function (el, opts) {
    opts = opts || {};
    var block = el.closest('.w26-count') || el.parentNode, labelEl = block.querySelector('[data-count-label]');
    var to = opts.to == null ? +(el.getAttribute('data-w26-count') || 100) : opts.to;
    var fmt = opts.format || function (n) { return Math.round(n).toLocaleString('en-US'); };
    var stages = opts.stages || [{ at: 0, to: to, dur: opts.duration || 1950, ease: NS.ease.count }];
    var tiers = opts.tiers || [], tier = -1, end = 0, timers = [];
    each(stages, function (s) { end = Math.max(end, s.at + s.dur); });
    function setTier(ix) {
      var t = tiers[ix]; tier = ix;
      if (t.theme) { block.setAttribute('data-theme', t.theme); block.style.color = ''; } else if (t.color) block.style.color = t.color;
      if (labelEl && t.label != null && labelEl.textContent !== t.label) {
        if (RM || ix === 0) { labelEl.textContent = t.label; return; }
        var out = labelEl.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 100, fill: 'forwards' });
        out.onfinish = function () {
          labelEl.textContent = t.label; out.cancel();
          labelEl.animate([{ opacity: 0, transform: 'scale(0.73)' }, { opacity: 1, transform: 'scale(1)' }], { duration: 300, easing: 'cubic-bezier(0.3, 0.95, 0.85, 1)' });
        };
      }
    }
    function at(ms) {
      var v = 0;
      for (var i = 0; i < stages.length; i++) {
        var s = stages[i]; if (ms < s.at) break;
        var a = i ? stages[i - 1].to : (opts.from || 0);
        v = a + (s.to - a) * (s.ease || NS.ease.count)(clamp((ms - s.at) / s.dur, 0, 1));
      }
      el.textContent = fmt(v);
      for (var k = tiers.length - 1; k > tier; k--) if (ms >= tiers[k].at) { setTier(k); break; }
    }
    function done() {
      if (opts.onDone) opts.onDone();
      if (el.classList.contains('w26-hero')) {           /* the bloom: 0.5 s after the count, 1.3 s up, 0.6 s hold, slow decay */
        timers.push(setTimeout(function () { el.style.transitionDuration = '1300ms'; el.classList.add('is-glow'); }, 500));
        timers.push(setTimeout(function () { el.style.transitionDuration = '2400ms'; el.classList.remove('is-glow'); }, 2400));
      }
    }
    el.classList.remove('is-glow');
    if (RM) { at(end); done(); return { stop: function () {} }; }
    at(0);
    var t0 = performance.now(), run = loop(el, function () {
      var ms = performance.now() - t0; at(ms);
      if (ms >= end) { run.stop(); done(); }
    }, 0);
    return { stop: function () { run.stop(); each(timers, clearTimeout); }, duration: end };
  };
  /* The measured four-stage count of the minutes page, on a whole-second clock, with its praise tiers. */
  NS.CountUp.minutes = function (final, labels) {
    labels = labels || ['Solid', 'Well done', 'Superb', 'Outstanding'];
    return {
      stages: [
        { at: 0, to: 500, dur: 1690, ease: bezier(0.4, 0, 0.2, 1) }, { at: 2000, to: 2000, dur: 700, ease: bezier(0.4, 0, 0.2, 1) },
        { at: 3000, to: 10000, dur: 680, ease: bezier(0.3, 0, 0.46, 1) }, { at: 4000, to: final, dur: 2000, ease: bezier(0.3, 0, 0.4, 1) }
      ],
      tiers: [
        { at: 0, label: labels[0], color: 'var(--tier-1)' }, { at: 1000, label: labels[1], color: 'var(--tier-2)' },
        { at: 2000, label: labels[2], theme: 'lilac' }, { at: 3000, label: labels[3], theme: 'lime' }
      ]
    };
  };

  /* ---------- Equalizer ---------- */
  /* Three bars. In the pill each picks a new random height between 3 and 14.7 every 267 ms and ramps to it linearly.
     In a list row (.w26-eq--row) heights step through 4, 10, 16, 22 every 250 ms. */
  NS.Equalizer = function (el) {
    if (!el.children.length) el.innerHTML = '<i></i><i></i><i></i>';
    var row = el.classList.contains('w26-eq--row'), ms = row ? 250 : 267, steps = [4, 10, 16, 22], n = 0;
    each(el.children, function (b) { b.style.transition = 'height ' + ms + 'ms linear'; });
    function set() {
      each(el.children, function (b, i) { b.style.height = (row ? steps[(n * (i + 1) + i * 2) % 4] : (3 + Math.random() * 11.7).toFixed(1)) + 'px'; });
      n++;
    }
    set(); if (RM) return { stop: function () {} };
    var id = setInterval(function () { if (!el.isConnected) { clearInterval(id); return; } set(); }, ms);
    return { stop: function () { clearInterval(id); } };
  };

  /* ---------- Marquee ---------- */
  /* Overflowing now-playing text holds for 0.9 s, slides to its end on a sine ease (26 pt/s average, 41 peak),
     and stops there. No loop. Only the clipped side gets a 10 pt fade. */
  NS.Marquee = function (el, opts) {
    opts = opts || {};
    var inner = el.firstElementChild; if (!inner) return null;
    var over = inner.scrollWidth - el.clientWidth;
    el.classList.remove('is-clipped-end', 'is-clipped-both', 'is-clipped-start'); inner.style.transform = '';
    if (over <= 1) return null;
    el.classList.add('is-clipped-end');
    if (RM) return null;
    var hold = opts.hold == null ? 900 : opts.hold, dur = over / (opts.speed || 26) * 1000;
    var a = inner.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(' + -over + 'px)' }], { duration: dur, delay: hold, easing: 'cubic-bezier(0.37, 0, 0.63, 1)', fill: 'forwards' });
    var t1 = setTimeout(function () { el.classList.replace('is-clipped-end', 'is-clipped-both'); }, hold);
    a.onfinish = function () { el.classList.remove('is-clipped-both'); el.classList.add('is-clipped-start'); };
    return { stop: function () { clearTimeout(t1); a.cancel(); } };
  };

  /* ---------- NowPlaying: the mark that opens into a pill ---------- */
  /* NowPlaying(el) wires an existing .w26-nowplaying. open(title, artist) widens the disc into the pill in 250 ms;
     close() takes 180 ms and leaves the plain white disc. */
  NS.NowPlaying = function (el) {
    var text = el.querySelector('.w26-nowplaying__text'), eqEl = el.querySelector('.w26-eq'), mq = null;
    if (!eqEl) { eqEl = make('span', 'w26-eq'); el.insertBefore(eqEl, el.firstChild); }
    if (!text) { text = make('span', 'w26-nowplaying__text', '<span></span>'); el.appendChild(text); }
    if (!eqEl.__w26) eqEl.__w26 = NS.Equalizer(eqEl);
    function run() { if (mq) mq.stop(); mq = NS.Marquee(text); }
    var api = {
      open: function (title, artist) {
        if (title != null) { text.firstElementChild.textContent = ''; var b = make('b'); b.textContent = title; var s = make('span'); s.textContent = ' · ' + (artist || ''); text.firstElementChild.appendChild(b); if (artist) text.firstElementChild.appendChild(s); }
        el.classList.remove('is-closed'); setTimeout(run, 260);
      },
      close: function () { if (mq) mq.stop(); el.classList.add('is-closed'); },
      toggle: function () { if (el.classList.contains('is-closed')) api.open(); else api.close(); }
    };
    if (!el.classList.contains('is-closed')) setTimeout(run, 60);
    return api;
  };

  /* ---------- Story: the frame and its chrome ---------- */
  /* Story(section) fills a .w26-story from its attributes, so a page is one element plus its copy:
     data-art="arcs|rings|blobs|fan|portal"  field art behind the copy (data-art-opts takes JSON)
     data-glows       tinted corner light instead of, or under, the art
     data-grain       film grain over the art
     data-now="Title|Artist"   now-playing pill in the top bar; without it the plain mark
     data-bar="none"  leave the top bar out (inside a Pager, which owns one)
     data-timer="3000"         timer line, in ms; controls enter when it completes
     data-next, data-share="Share this story", data-badge="TOP|20", data-dots="3/5", data-cta="Label" */
  NS.Story = function (el) {
    if (el.__w26story) return el.__w26story; el.__w26story = { el: el };
    var A = function (n) { return el.getAttribute(n); }, has = function (n) { return el.hasAttribute(n); };
    var first = el.firstChild;
    function under(node) { el.insertBefore(node, first); return node; }
    if (has('data-glows')) under(make('div', 'w26-glows'));
    if (A('data-art')) {
      var c = under(make('canvas', 'w26-story__art')); c.setAttribute('data-kind', A('data-art')); if (A('data-art-opts')) c.setAttribute('data-opts', A('data-art-opts'));
      c.__w26 = NS.FieldArt(c, {});
    }
    if (has('data-grain')) { var g = under(make('i', 'w26-grain')); g.__w26 = NS.Grain(g); }
    if (A('data-bar') !== 'none') {
      var tb = NS.TopBar(); el.appendChild(tb.el); el.__w26story.nowPlaying = tb.nowPlaying;
      if (A('data-now')) { var parts = A('data-now').split('|'); tb.nowPlaying.open(parts[0], parts[1]); }
    }
    if (A('data-timer')) { var tm = make('div', 'w26-timer'); tm.setAttribute('data-duration', A('data-timer')); el.appendChild(tm); }
    if (has('data-next') || A('data-share') || A('data-badge') || A('data-dots') || A('data-cta')) {
      var row = make('div', 'w26-controls');
      if (has('data-next')) row.appendChild(make('div', 'w26-next', '<span class="w26-next__label">Next</span><button class="w26-iconbtn" aria-label="Next">' + ICON.down + '</button>'));
      if (A('data-share') || A('data-cta')) { var pill = make('button', 'w26-pill' + (A('data-cta') ? ' w26-pill--key' : '')); pill.textContent = A('data-cta') || A('data-share'); row.appendChild(pill); }
      if (A('data-dots')) { var d = A('data-dots').split('/'), dots = make('div', 'w26-dots w26-dots--page'); for (var i = 1; i <= +d[1]; i++) dots.appendChild(make('i', i === +d[0] ? 'is-on' : '')); el.appendChild(dots); }
      if (A('data-badge')) { var b = A('data-badge').split('|'), badge = make('button', 'w26-badge'); badge.appendChild(document.createTextNode(b[0])); var big = make('b'); big.textContent = b[1] || ''; badge.appendChild(big); badge.addEventListener('click', function () { badge.classList.toggle('is-on'); }); row.appendChild(badge); }
      el.appendChild(row);
    }
    return el.__w26story;
  };

  /* TopBar(): the fixed bar: back, the mark that becomes the now-playing pill, sound. Returns {el, nowPlaying}. */
  NS.TopBar = function () {
    var bar = make('div', 'w26-topbar', '<button class="w26-iconbtn" aria-label="Back">' + ICON.back + '</button><div class="w26-topbar__slot"><div class="w26-nowplaying is-closed"></div></div><button class="w26-iconbtn" aria-label="Sound">' + ICON.sound + '</button>');
    var np = bar.querySelector('.w26-nowplaying'); np.__w26 = NS.NowPlaying(np);
    return { el: bar, nowPlaying: np.__w26 };
  };

  /* play(story): run a page from its first frame: entrances, counts, then the timer and the controls. */
  NS.play = function (story) {
    var st = story.__w26play; if (st) each(st, function (x) { if (x && x.stop) x.stop(); });
    st = story.__w26play = [];
    var controls = story.querySelector('.w26-controls'), timer = story.querySelector('.w26-timer'), counts = all(story, '[data-w26-count]');
    if (controls) controls.classList.remove('is-in');
    NS.Reveal(story);
    each(counts, function (el, i) {
      var final = +el.getAttribute('data-w26-count'), o = el.getAttribute('data-preset') === 'minutes' ? NS.CountUp.minutes(final, (el.getAttribute('data-labels') || '').split('|').filter(Boolean).length ? el.getAttribute('data-labels').split('|') : null) : { to: final };
      var delay = +(el.getAttribute('data-delay') || 0);
      if (!timer && i === counts.length - 1) o.onDone = function () { var id = setTimeout(function () { if (controls) controls.classList.add('is-in'); }, 250); st.push({ stop: function () { clearTimeout(id); } }); };
      el.textContent = '0';
      var id = setTimeout(function () { st.push(NS.CountUp(el, o)); }, RM ? 0 : delay); st.push({ stop: function () { clearTimeout(id); } });
    });
    if (timer) st.push(NS.Timer(timer, {}));
    else if (!counts.length && controls) { var id2 = setTimeout(function () { controls.classList.add('is-in'); }, RM ? 0 : 900); st.push({ stop: function () { clearTimeout(id2); } }); }
  };
  NS.rest = function (story) {            /* back to the frame before anything entered */
    var st = story.__w26play; if (st) each(st, function (x) { if (x && x.stop) x.stop(); }); story.__w26play = [];
    NS.Reveal.reset(story);
    var c = story.querySelector('.w26-controls'); if (c) c.classList.remove('is-in');
    var t = story.querySelector('.w26-timer'); if (t) { t.classList.remove('is-done'); }
  };

  /* ---------- Pager: one page pushes the next ---------- */
  /* Pager(el): pages are the .w26-story children. A change is a vertical push of the full height in 380 ms on
     cubic-bezier(0.24, 0.55, 0.37, 1). The top bar belongs to the pager and stays put. Wheel, swipe, arrow keys and
     each page's Next button all call go(). */
  NS.Pager = function (el, opts) {
    opts = opts || {};
    var pages = [].filter.call(el.children, function (c) { return c.classList.contains('w26-story'); }), ix = -1, lock = 0;
    function go(i) {
      i = clamp(i, 0, pages.length - 1); if (i === ix) return;
      var prev = ix; ix = i;
      each(pages, function (p, j) { p.classList.toggle('is-above', j < i); p.classList.toggle('is-below', j > i); });
      NS.rest(pages[i]);
      setTimeout(function () { if (ix !== i) return; NS.play(pages[i]); if (prev >= 0 && prev !== i) NS.rest(pages[prev]); }, prev < 0 || RM ? 0 : 200);
      if (opts.onChange) opts.onChange(i, pages[i]);
    }
    function step(d) { var now = Date.now(); if (now - lock < 450) return; lock = now; go(ix + d); }
    el.addEventListener('wheel', function (e) { if (Math.abs(e.deltaY) < 12) return; e.preventDefault(); step(e.deltaY > 0 ? 1 : -1); }, { passive: false });
    var y0 = null;
    el.addEventListener('pointerdown', function (e) { y0 = e.clientY; });
    el.addEventListener('pointerup', function (e) { if (y0 == null) return; var dy = e.clientY - y0; y0 = null; if (Math.abs(dy) > 44) step(dy < 0 ? 1 : -1); });
    el.addEventListener('click', function (e) { if (e.target.closest && e.target.closest('.w26-next')) step(1); });
    if (!el.hasAttribute('tabindex')) el.setAttribute('tabindex', '0');
    el.addEventListener('keydown', function (e) { if (e.key === 'ArrowDown' || e.key === 'PageDown') { e.preventDefault(); step(1); } if (e.key === 'ArrowUp' || e.key === 'PageUp') { e.preventDefault(); step(-1); } });
    each(pages, function (p, j) { p.style.transition = 'none'; p.classList.toggle('is-below', j > 0); });
    void el.offsetWidth; each(pages, function (p) { p.style.transition = ''; });
    go(opts.start || 0);
    return { go: go, next: function () { go(ix + 1); }, prev: function () { go(ix - 1); }, index: function () { return ix; }, pages: pages };
  };

  /* ---------- YearChips ---------- */
  /* YearChips(el, {onChange}): the chosen chip sits in the centre; the row scrolls one pitch in 300 ms. The theme
     rotates lilac, coral, lime by index on the nearest .w26-story (or data-theme-target). At a change the chip, the
     edge glow and the hue cut together; the glow holds its peak for 300 ms and decays over 1000 ms. */
  NS.YearChips = function (el, opts) {
    opts = opts || {};
    var row = el.querySelector('.w26-chips__row'), chips = all(row, '.w26-chip'), themes = opts.themes || ['lilac', 'coral', 'lime'], cur = -1;
    var target = opts.themeTarget || el.closest('[data-theme-target]') || el.closest('.w26-story') || el, glowTo = 0;
    function centre(i, instant) {
      var c = chips[i], x = el.clientWidth / 2 - (c.offsetLeft + c.offsetWidth / 2);
      if (instant) { row.style.transition = 'none'; row.style.transform = 'translateX(' + x + 'px)'; void row.offsetWidth; row.style.transition = ''; } else row.style.transform = 'translateX(' + x + 'px)';
    }
    function select(i, instant) {
      if (i === cur || !chips[i]) return; cur = i;
      each(chips, function (c, j) { c.setAttribute('aria-pressed', j === i ? 'true' : 'false'); });
      if (opts.theme !== false) target.setAttribute('data-theme', themes[i % themes.length]);
      centre(i, instant);
      var glow = target.querySelector('.w26-edgeglow');
      if (glow && !instant) { glow.classList.add('is-peak'); clearTimeout(glowTo); glowTo = setTimeout(function () { glow.classList.remove('is-peak'); }, 300); }
      if (opts.onChange) opts.onChange(i, chips[i], !!instant);
    }
    each(chips, function (c, i) { c.addEventListener('click', function () { select(i); }); });
    var start = 0; each(chips, function (c, i) { if (c.getAttribute('aria-pressed') === 'true') start = i; });
    select(opts.start == null ? start : opts.start, true);
    return { select: select, index: function () { return cur; } };
  };

  /* Roll(el, text): replace a .w26-roll group by rolling the new value up from below in 250 ms. */
  NS.Roll = function (el, text) {
    var old = el.textContent;
    if (RM || old === text) { el.textContent = text; return; }
    el.innerHTML = ''; var col = make('span'), a = make('span'), b = make('span'); a.textContent = old; b.textContent = text; col.appendChild(a); col.appendChild(b); el.appendChild(col);
    void col.offsetWidth; col.classList.add('is-rolled');
    setTimeout(function () { if (col.parentNode === el) el.textContent = text; }, 270);
  };

  /* ---------- CoverGrid: a wall of covers with a roaming lens ---------- */
  /* CoverGrid(el, {covers, onDone}): five columns on an 82 pt pitch. A resting cover is 25 pt at 13% opacity;
     within 175 pt of the lens it grows as 82 - 0.42 (d - 40), full size inside 40 pt. The lens roams at 460 pt/s.
     lock(i): the lens settles on cover i, the camera pushes in to 2x over 617 ms, holds 367 ms, then flies
     through it (x2.2 and fade, 300 ms, quadratic ease-in). covers: image URLs, or omit for placeholders. */
  NS.CoverGrid = function (el, opts) {
    opts = opts || {};
    var plane = el.querySelector('.w26-covergrid__plane') || el.appendChild(make('div', 'w26-covergrid__plane'));
    var covers = opts.covers || [], tiles = [], cols = 5, rows = 11, pitch = 82, n = 0;
    plane.innerHTML = '';
    for (var r = 0; r < rows; r++) for (var c = 0; c < cols; c++) {
      var t = make('i', covers.length ? '' : 'w26-ph w26-ph--' + ((r * 3 + c * 5 + ((r * c) % 4)) % 6 + 1));
      if (covers.length) t.style.backgroundImage = 'url("' + covers[n % covers.length] + '")';
      t.style.left = (201 + (c - 2) * pitch) + 'px'; t.style.top = (437 + (r - 5) * pitch) + 'px';
      plane.appendChild(t); tiles.push({ el: t, x: 201 + (c - 2) * pitch, y: 437 + (r - 5) * pitch }); n++;
    }
    var fx = 201, fy = 437, tx = 120, ty = 300, locked = -1, phase = 0, since = 0;
    function retarget() { var k = tiles[(Math.random() * tiles.length) | 0]; if (k.y < 150 || k.y > 730) return retarget(); tx = k.x; ty = k.y; }
    function paint() {
      for (var i = 0; i < tiles.length; i++) {
        var k = tiles[i], d = Math.sqrt((k.x - fx) * (k.x - fx) + (k.y - fy) * (k.y - fy));
        var size = d < 40 ? 82 : d < 175 ? 82 - 0.42 * (d - 40) : 25; if (size < 25) size = 25;
        var f = (size - 25) / 57;
        k.el.style.transform = 'scale(' + (size / 82).toFixed(3) + ')'; k.el.style.opacity = (0.13 + 0.87 * f).toFixed(3); k.el.style.zIndex = f > 0.02 ? Math.round(f * 50) : 0;
      }
    }
    function frame(t, dt) {
      var dx = tx - fx, dy = ty - fy, dist = Math.sqrt(dx * dx + dy * dy), stepLen = 460 * dt;
      if (dist <= stepLen) { fx = tx; fy = ty; if (locked < 0) retarget(); else if (phase === 0) { phase = 1; since = 0; } }
      else { fx += dx / dist * stepLen; fy += dy / dist * stepLen; }
      paint();
      if (phase > 0) {
        since += dt * 1000; var s = 1, o = 1;
        if (phase === 1) { s = 1 + NS.ease.inOut(since / 617); if (since >= 617) { phase = 2; since = 0; } }
        else if (phase === 2) { s = 2; if (since >= 367) { phase = 3; since = 0; } }
        else if (phase === 3) { var p = clamp(since / 300, 0, 1); s = 2 * (1 + 1.2 * p * p); o = 1 - p * p; if (p >= 1) { phase = 4; if (opts.onDone) opts.onDone(locked); } }
        else { s = 4.4; o = 0; }
        plane.style.transformOrigin = tx + 'px ' + ty + 'px';
        var m = clamp(s - 1, 0, 1);
        plane.style.transform = 'translate(' + ((201 - tx) * m).toFixed(1) + 'px,' + ((437 - ty) * m).toFixed(1) + 'px) scale(' + s.toFixed(3) + ')';
        plane.style.opacity = o;
      }
    }
    retarget(); paint();
    var run = RM ? null : loop(el, frame, 0);
    return {
      lock: function (i) { locked = i == null ? 27 : i; phase = 0; tx = tiles[locked].x; ty = tiles[locked].y; },
      reset: function () { locked = -1; phase = 0; plane.style.transform = ''; plane.style.opacity = 1; retarget(); },
      stop: function () { if (run) run.stop(); }
    };
  };

  /* ---------- CardStack: tap to flip, swipe to deal the next ---------- */
  /* CardStack(scene): .w26-card children, first child on top. Tap flips the top card (320 ms). A leftward swipe,
     or next(), throws it off (167 ms) and the rest step up one slot (283 ms). */
  NS.CardStack = function (scene, opts) {
    opts = opts || {};
    var cards = [].slice.call(all(scene, '.w26-card')), top = 0;
    function lay() { each(cards, function (c, i) { var d = i - top; c.style.zIndex = 50 - i; if (d >= 0) { c.setAttribute('data-depth', Math.min(d, 4)); c.classList.remove('is-thrown'); } }); }
    function next() {
      if (top >= cards.length - 1) return false;
      var c = cards[top]; c.removeAttribute('data-depth'); c.classList.remove('is-flipped'); c.classList.add('is-thrown'); top++; lay();
      if (opts.onChange) opts.onChange(top, cards[top]); return true;
    }
    function flip() { var c = cards[top]; c.removeAttribute('data-depth'); c.classList.toggle('is-flipped'); if (!c.classList.contains('is-flipped')) setTimeout(function () { if (cards[top] === c) c.setAttribute('data-depth', '0'); }, 340); }
    var x0 = null, moved = false;
    scene.addEventListener('pointerdown', function (e) { x0 = e.clientX; moved = false; });
    scene.addEventListener('pointerup', function (e) { if (x0 == null) return; var dx = e.clientX - x0; x0 = null; if (dx < -40) { moved = true; next(); } });
    scene.addEventListener('click', function () { if (!moved) flip(); moved = false; });
    lay();
    return { next: next, flip: flip, reset: function () { top = 0; each(cards, function (c) { c.classList.remove('is-flipped', 'is-thrown'); }); lay(); }, index: function () { return top; } };
  };

  /* ---------- Crate: flick through record sleeves ---------- */
  /* Crate(el, {meta, onChange}): the last child is the front sleeve. Drag follows the finger with 0.05 deg of tilt
     per point; past 50 pt it is thrown off in 170 ms and goes to the back, and the next settles in 250 ms.
     A linked .w26-songmeta (opts.meta) blanks for 130 ms between sleeves: out 83 ms, in 367 ms. */
  NS.Crate = function (el, opts) {
    opts = opts || {};
    var meta = opts.meta || null, ix = 0, count = el.children.length, x0 = null, front = null;
    function next() {
      var f = el.lastElementChild; if (!f || f.classList.contains('is-thrown')) return;
      f.style.transform = ''; f.classList.add('is-thrown'); ix = (ix + 1) % count;
      if (meta) meta.classList.add('is-out');
      setTimeout(function () { f.style.transition = 'none'; f.classList.remove('is-thrown'); el.insertBefore(f, el.firstChild); void f.offsetWidth; f.style.transition = ''; }, 190);
      setTimeout(function () { if (opts.onChange) opts.onChange(ix, el.lastElementChild); if (meta) meta.classList.remove('is-out'); }, 213);
    }
    function nudge() { var f = el.lastElementChild; f.classList.remove('is-nudge'); void f.offsetWidth; f.classList.add('is-nudge'); }
    el.addEventListener('pointerdown', function (e) { front = el.lastElementChild; if (e.target !== front) { front = null; return; } x0 = e.clientX; front.setPointerCapture(e.pointerId); front.style.transition = 'none'; });
    el.addEventListener('pointermove', function (e) { if (x0 == null || !front) return; var dx = e.clientX - x0; front.style.transform = 'translateX(' + dx + 'px) rotate(' + (dx * 0.05) + 'deg)'; });
    function up(e) { if (x0 == null || !front) return; var dx = e.clientX - x0; x0 = null; front.style.transition = ''; if (Math.abs(dx) > 50) next(); else front.style.transform = ''; front = null; }
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    return { next: next, nudge: nudge, index: function () { return ix; } };
  };

  /* ---------- mount: wire everything found in the document ---------- */
  function once(el, fn) { if (!el.__w26) el.__w26 = fn(el) || 1; }
  NS.mount = function (root) {
    root = root || document;
    each(all(root, '.w26-story[data-w26-story]'), function (el) { NS.Story(el); });
    each(all(root, 'canvas[data-w26-field]'), function (el) { once(el, function () { return NS.FieldArt(el, {}); }); });
    each(all(root, 'canvas[data-w26-streaks]'), function (el) { once(el, function () { return NS.Streaks(el, {}); }); });
    each(all(root, '.w26-grain'), function (el) { once(el, NS.Grain); });
    each(all(root, '.w26-eq'), function (el) { once(el, NS.Equalizer); });
    each(all(root, '.w26-nowplaying'), function (el) { once(el, NS.NowPlaying); });
    each(all(root, '.w26-chips[data-w26-chips]'), function (el) { once(el, function () { return NS.YearChips(el, {}); }); });
    each(all(root, '.w26-cardscene[data-w26-stack]'), function (el) { once(el, function () { return NS.CardStack(el, {}); }); });
    each(all(root, '.w26-crate[data-w26-crate]'), function (el) { once(el, function () { return NS.Crate(el, { meta: el.parentNode.querySelector('.w26-songmeta') }); }); });
    each(all(root, '.w26-covergrid[data-w26-covers]'), function (el) { once(el, function () { return NS.CoverGrid(el, {}); }); });
    each(all(root, '.w26-pager[data-w26-pager]'), function (el) { once(el, function () { return NS.Pager(el, {}); }); });
    each(all(root, '.w26-story[data-w26-play]'), function (el) { if (el.__w26played || el.parentNode.classList.contains('w26-pager')) return; el.__w26played = 1; NS.play(el); });
    each(all(root, '[data-w26-replay]'), function (btn) { once(btn, function () { btn.addEventListener('click', function () { var sel = btn.getAttribute('data-w26-replay'); each(sel ? all(document, sel) : all(document, '.w26-story[data-w26-play]'), NS.play); }); }); });
  };
  function boot() { var go = function () { NS.mount(document); }; if (document.fonts && document.fonts.ready) document.fonts.ready.then(go, go); else go(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
