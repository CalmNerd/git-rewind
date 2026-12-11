// Small logos (the story header and the summary card's foot) rest on the still frame and play the animated logo
// only while hovered. Each hover gets a fresh copy of the animated SVG (a new blob URL), so the animation starts
// from its resting pose instead of wherever a shared timeline happens to be, and the logo never blinks out.
const LIVE = '.rw-topbrand, .w26-sharecard__foot';
const START = '-0.6s'; // 0.2 of the 3s loop: both triangles in place

let svgText;
async function liveUrl() {
  svgText ??= fetch(new URL('../assets/mark.svg', import.meta.url)).then((r) => r.text())
    .then((t) => t.replace(/repeatCount="indefinite"/g, `repeatCount="indefinite" begin="${START}"`))
    .catch(() => null);
  const t = await svgText;
  return t && URL.createObjectURL(new Blob([t], { type: 'image/svg+xml' }));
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
