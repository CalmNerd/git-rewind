// Small logos (the story header and the summary card's foot) rest on the still frame (assets/mark-still.svg) and
// play the animated logo only while hovered. Each hover gets a fresh copy of the animated SVG (a new blob URL),
// started at its resting pose, which is exactly the still frame. The copy is decoded before it is swapped in, so
// the switch shows no empty frame.
const LIVE = '.rw-topbrand, .w26-sharecard__foot';
const START = '-1s'; // 1s into the 8s loop: entrance done, both triangles in place (the still frame)

let svgText;
async function liveUrl() {
  svgText ??= fetch(new URL('../assets/mark.svg', import.meta.url)).then((r) => r.text())
    .then((t) => t.replace(/repeatCount="indefinite"/g, `repeatCount="indefinite" begin="${START}"`))
    .catch(() => null);
  const t = await svgText;
  if (!t) return null;
  const url = URL.createObjectURL(new Blob([t], { type: 'image/svg+xml' }));
  const img = new Image();
  img.src = url;
  try { await img.decode(); } catch (e) { /* swap anyway */ }
  return url;
}

export function initLogoHover() {
  if (!matchMedia('(hover: hover)').matches) return;
  document.addEventListener('pointerover', async (e) => {
    const el = e.target.closest?.(LIVE);
    if (!el || el.dataset.live) return;
    el.dataset.live = '1';
    const url = await liveUrl();
    if (!url || !el.dataset.live) { if (url) URL.revokeObjectURL(url); return; }
    el.style.setProperty('--rw-mark-live', `url("${url}")`);
    el._liveUrl = url;
  });
  document.addEventListener('pointerout', (e) => {
    const el = e.target.closest?.(LIVE);
    if (!el || el.contains(e.relatedTarget)) return;
    delete el.dataset.live;
    el.style.removeProperty('--rw-mark-live');
    if (el._liveUrl) { URL.revokeObjectURL(el._liveUrl); el._liveUrl = null; }
  });
}
