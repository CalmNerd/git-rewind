// Share card export: draws the 9:16 card at 1080 x 1920 on a canvas, matching the on-screen .w26-sharecard
// (293.4 x 521.3 pt), and saves or shares it as a PNG.
import { siteName } from './config.js';
import { fmt, sized } from './util.js';

const W = 1080, H = 1920, K = W / 293.4;

function loadImage(src) {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function fieldArt(theme) {
  const host = document.createElement('div');
  host.setAttribute('data-theme', theme);
  host.style.cssText = 'position:fixed;left:-9999px;top:0;width:10px;height:10px;overflow:hidden';
  const c = document.createElement('canvas');
  host.appendChild(c); document.body.appendChild(host);
  window.W26.FieldArt(c, { kind: 'rings', animate: false, res: 140, time: 1.3 });
  return { canvas: c, host, key: getComputedStyle(host).getPropertyValue('--key').trim() || '#968ef1', ground: getComputedStyle(host).getPropertyValue('--ground').trim() || '#1c1c1c' };
}

function fitText(ctx, text, maxW) {
  if (ctx.measureText(text).width <= maxW) return text;
  let t = text;
  while (t.length > 1 && ctx.measureText(t + '…').width > maxW) t = t.slice(0, -1);
  return t + '…';
}

export async function renderShareCard(m) {
  await Promise.all([
    document.fonts.load('900 40px Archivo'), document.fonts.load('700 40px Figtree'), document.fonts.load('400 40px Figtree'),
  ]).catch(() => {});
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d');
  const art = fieldArt(m.theme);
  ctx.fillStyle = art.ground; ctx.fillRect(0, 0, W, H);
  ctx.save();
  if ('filter' in ctx) ctx.filter = `blur(${Math.round(7 * K)}px)`;
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(art.canvas, -0.04 * W, -0.04 * H, 1.08 * W, 1.08 * H);
  ctx.restore();
  art.host.remove();

  // Grain: luminance noise, overlay-ish.
  const g = ctx.getImageData(0, 0, W, H), d = g.data;
  for (let i = 0; i < d.length; i += 4) { const n = (Math.random() + Math.random() + Math.random() - 1.5) * 9; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
  ctx.putImageData(g, 0, 0);

  // Photo
  const ps = 171.3 * K, px = (W - ps) / 2, py = 44 * K;
  const img = await loadImage(sized(m.user.avatar, 640));
  if (img) ctx.drawImage(img, px, py, ps, ps); else { ctx.fillStyle = '#232323'; ctx.fillRect(px, py, ps, ps); }

  const key = art.key;
  ctx.fillStyle = key; ctx.textBaseline = 'alphabetic';
  if ('fontStretch' in ctx) ctx.fontStretch = 'expanded';
  ctx.textAlign = 'center';
  ctx.font = `900 ${13 * K}px Archivo, "Arial Black", sans-serif`;
  ctx.fillText(fitText(ctx, '@' + m.user.login, W * 0.85), W / 2, 238 * K);
  if ('fontStretch' in ctx) ctx.fontStretch = 'normal';
  ctx.textAlign = 'left';

  const colX = [0.075 * W, 0.075 * W + (W * (1 - 0.075 - 0.04)) * (1.21 / 2.21)];
  const colW = (W * (1 - 0.075 - 0.04)) * (1 / 2.21) - 8 * K;
  const list = (x, top, title, items, maxW) => {
    ctx.font = `400 ${13.3 * K}px Figtree, sans-serif`;
    ctx.fillText(title, x, top + 12 * K);
    ctx.font = `700 ${13.3 * K}px Figtree, sans-serif`;
    items.forEach((t, i) => ctx.fillText(fitText(ctx, `${i + 1} ${t}`, maxW), x, top + (12 + 6 + 15.67 * (i + 1)) * K));
  };
  list(colX[0], 262 * K, 'Top Languages', (m.languages.length ? m.languages.slice(0, 5) : [{ name: '–' }]).map((l) => l.name), colX[1] - colX[0] - 10 * K);
  list(colX[1], 262 * K, 'Top Repos', (m.topRepos.length ? m.topRepos.slice(0, 5) : [{ name: '–' }]).map((r) => r.name), colW);

  const stat = (x, title, value, maxW) => {
    ctx.font = `400 ${13.3 * K}px Figtree, sans-serif`;
    ctx.fillText(title, x, 412 * K);
    ctx.font = `700 ${22 * K}px Figtree, sans-serif`;
    ctx.fillText(fitText(ctx, value, maxW), x, 440 * K);
  };
  stat(colX[0], 'Contributions', fmt(m.totals.contributions ?? m.totals.contributionsEstimate), colX[1] - colX[0] - 10 * K);
  // Dev type wraps onto two lines at the smaller size, like the on-screen card.
  ctx.font = `400 ${13.3 * K}px Figtree, sans-serif`;
  ctx.fillText('Dev type', colX[1], 412 * K);
  ctx.font = `700 ${16 * K}px Figtree, sans-serif`;
  const words = m.archetype.name.replace(/^The /, '').split(' '), lines = [''];
  for (const w of words) { const t = lines[lines.length - 1] ? lines[lines.length - 1] + ' ' + w : w; if (ctx.measureText(t).width > colW && lines[lines.length - 1]) lines.push(w); else lines[lines.length - 1] = t; }
  lines.slice(0, 2).forEach((l, i) => ctx.fillText(fitText(ctx, l, colW), colX[1], (434 + i * 18) * K));

  // Foot: the mark disc and the lockup.
  const fy = H - 16 * K - 13 * K, mx = colX[0] + 13 * K, r = 13 * K;
  await drawMark(ctx, mx, fy, r, { disc: true });
  ctx.fillStyle = key;
  if ('fontStretch' in ctx) ctx.fontStretch = 'expanded';
  ctx.font = `900 ${10 * K}px Archivo, "Arial Black", sans-serif`;
  ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
  ctx.fillText(siteName().toUpperCase(), W - 0.075 * W, fy);
  return canvas;
}

// The logo (assets/mark.svg), loaded once and drawn as an image at any size.
let markImg;
function loadMark() {
  if (!markImg) markImg = new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = new URL('../assets/mark.svg', import.meta.url).href;
  });
  return markImg;
}
export async function drawMark(ctx, cx, cy, r, { disc = false } = {}) {
  const img = await loadMark();
  if (disc) {
    // The white-to-lilac disc, darker on the right, the logo sits on in shared images.
    const g = ctx.createLinearGradient(cx - r, cy - r * 0.27, cx + r, cy + r * 0.27); // lighter left, darker right
    g.addColorStop(0, '#ffffff'); g.addColorStop(0.35, '#cfc9fd'); g.addColorStop(1, '#6a5ce0');
    ctx.save(); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    r *= 0.68;
  }
  if (img) { ctx.drawImage(img, cx - r, cy - r, r * 2, r * 2); return; }
  // Fallback when the file can't load: two rewind triangles in the key colour.
  const k = r / 12;
  ctx.save(); ctx.fillStyle = '#968ef1'; ctx.translate(cx - r, cy - r);
  for (const x of [0, 8]) { ctx.beginPath(); ctx.moveTo((4 + x) * k, 12 * k); ctx.lineTo((12 + x) * k, 6 * k); ctx.lineTo((12 + x) * k, 18 * k); ctx.closePath(); ctx.fill(); }
  ctx.restore();
}

const fileName = (m) => `git-rewind-${m.year}-${m.user.login}.png`;

export function saveBlob(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

// Native share sheet with the image where the browser can; otherwise a download. Returns what happened.
export async function shareBlob(blob, name, text) {
  const file = new File([blob], name, { type: 'image/png' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], text }); return 'shared'; } catch (e) { if (e.name === 'AbortError') return 'cancelled'; }
  }
  saveBlob(blob, name);
  return 'downloaded';
}
const toBlob = (c) => new Promise((r) => c.toBlob(r, 'image/png'));

export async function downloadCard(m) {
  const blob = await toBlob(await renderShareCard(m));
  saveBlob(blob, fileName(m));
  return blob;
}

export async function shareCard(m) {
  const blob = await toBlob(await renderShareCard(m));
  return shareBlob(blob, fileName(m), `My ${m.year} in code: ${m.archetype.name}. ${fmt(m.totals.contributions ?? m.totals.contributionsEstimate)} contributions.`);
}
