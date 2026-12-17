// Injected before the page's own scripts when rendering. Replaces the clocks with one the renderer steps by hand,
// so timers, requestAnimationFrame, CSS transitions and Web Animations all advance exactly one frame per screenshot.
(() => {
  let now = 0, seq = 0, rafs = new Map(), timers = new Map();
  const base = Date.now();
  performance.now = () => now;
  Date.now = () => base + Math.round(now);
  window.requestAnimationFrame = fn => { rafs.set(++seq, fn); return seq; };
  window.cancelAnimationFrame = id => { rafs.delete(id); };
  window.setTimeout = (fn, ms = 0, ...a) => { timers.set(++seq, { fn, at: now + Math.max(0, +ms || 0), a }); return seq; };
  window.setInterval = (fn, ms = 0, ...a) => { timers.set(++seq, { fn, at: now + Math.max(1, +ms || 0), every: Math.max(1, +ms || 0), a }); return seq; };
  window.clearTimeout = window.clearInterval = id => { timers.delete(id); };
  const seen = new WeakMap();
  function syncAnimations() {
    for (const a of document.getAnimations()) {
      if (!seen.has(a)) { seen.set(a, now); try { a.pause(); a.currentTime = 0; } catch (e) {} continue; }
      const t = now - seen.get(a), end = a.effect ? a.effect.getComputedTiming().endTime : Infinity;
      try { if (isFinite(end) && t >= end) a.finish(); else a.currentTime = t; } catch (e) {}
    }
  }
  window.__vt = {
    step(dt) {
      const target = now + dt;
      for (let guard = 0; guard < 5000; guard++) {            // timers in due order
        let next = null, nid = 0;
        for (const [id, t] of timers) if (t.at <= target && (!next || t.at < next.at)) { next = t; nid = id; }
        if (!next) break;
        now = Math.max(now, next.at);
        if (next.every) next.at += next.every; else timers.delete(nid);
        try { typeof next.fn === 'function' && next.fn(...next.a); } catch (e) { console.error(e); }
      }
      now = target;
      const run = [...rafs.values()]; rafs.clear();
      for (const fn of run) { try { fn(now); } catch (e) { console.error(e); } }
      syncAnimations(); syncAnimations();                     // second pass catches transitions the first flush started
      return now;
    }
  };
})();
