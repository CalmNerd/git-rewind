// Draws one page's preview card (1200 x 630) for link previews on X, LinkedIn, Slack and the rest.
// Same ground, type and key colours as the story; the glows stand in for the field art.
import { ImageResponse } from 'workers-og';
import { THEMES } from '../src/preview.js';
import { siteParts } from '../src/config.js';

// The HTML parser behind workers-og does not decode entities, so text is cleaned rather than escaped.
const esc = (s) => String(s ?? '').replace(/[<>]/g, '').replace(/"/g, '”');

// Static TrueType instances of the two story fonts. Google Fonts serves .ttf to clients that are not browsers.
const FONTS = [
  { name: 'Archivo', weight: 900, css: 'https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@125,900' },
  { name: 'Figtree', weight: 400, css: 'https://fonts.googleapis.com/css2?family=Figtree:wght@400' },
  { name: 'Figtree', weight: 700, css: 'https://fonts.googleapis.com/css2?family=Figtree:wght@700' },
];
let fontsPromise;
function loadFonts() {
  if (!fontsPromise) {
    fontsPromise = Promise.all(FONTS.map(async (f) => {
      const css = await (await fetch(f.css, { cf: { cacheTtl: 604800, cacheEverything: true } })).text();
      const url = css.match(/src:\s*url\(([^)]+)\)/)?.[1];
      if (!url) throw new Error(`No font file for ${f.name}`);
      const data = await (await fetch(url, { cf: { cacheTtl: 604800, cacheEverything: true } })).arrayBuffer();
      return { name: f.name, weight: f.weight, style: 'normal', data };
    })).catch((e) => { fontsPromise = null; throw e; });
  }
  return fontsPromise;
}

// Shrinks the big line so long repo names and archetypes still fit on one or two lines.
function valueSize(s) {
  const n = s.length;
  return n <= 6 ? 168 : n <= 10 ? 128 : n <= 14 ? 104 : n <= 20 ? 84 : 66;
}

export async function drawCard({ card, login, name, avatar, site: siteName, markUrl }) {
  const th = THEMES[card.theme] || THEMES.lilac;
  const [g1, g2, g3, g4] = th.glow;
  const fonts = await loadFonts();
  const [site, domain] = siteParts(siteName);
  const big = card.value
    ? `<div style="display:flex;font-family:Archivo;font-weight:900;font-size:${valueSize(card.value)}px;line-height:1;color:${th.key};letter-spacing:-0.01em;text-shadow:0 0 40px ${g2}">${esc(card.value)}</div>`
    : '';
  const titleSize = card.value ? 44 : (card.title.length > 60 ? 54 : 64);
  if (card.kind === 'summary') return drawSummary({ card, th, g1, g2, g3, g4, fonts, login, name, avatar, site, domain, markUrl });
  const html = `
  <div style="display:flex;flex-direction:column;width:1200px;height:630px;background:#1c1c1c;position:relative;font-family:Figtree;color:#fff;overflow:hidden">
    <div style="display:flex;position:absolute;left:-260px;top:-300px;width:760px;height:760px;border-radius:50%;background-image:radial-gradient(circle, ${g4} 0%, ${g3} 22%, ${g2} 45%, ${g1} 62%, rgba(28,28,28,0) 72%)"></div>
    <div style="display:flex;position:absolute;right:-300px;bottom:-380px;width:820px;height:820px;border-radius:50%;background-image:radial-gradient(circle, ${g3} 0%, ${g2} 30%, ${g1} 55%, rgba(28,28,28,0) 70%)"></div>
    <div style="display:flex;position:absolute;left:0;top:0;width:1200px;height:630px;background-image:linear-gradient(90deg, rgba(28,28,28,0) 0%, rgba(28,28,28,0.55) 38%, rgba(28,28,28,0.75) 60%, rgba(28,28,28,0.3) 100%)"></div>
    <div style="display:flex;width:1200px;justify-content:space-between;align-items:center;padding:48px 64px 0 64px">
      <div style="display:flex;align-items:center">
        <img src="${markUrl}" width="84" height="84"/>
        <div style="display:flex;margin-left:18px;font-family:Archivo;font-weight:900;font-size:28px;letter-spacing:0.02em">GIT REWIND</div>
      </div>
      <div style="display:flex;align-items:center">
        ${avatar ? `<img src="${esc(avatar)}" width="76" height="76" style="border-radius:38px;margin-right:18px"/>` : ''}
        <div style="display:flex;flex-direction:column;align-items:flex-start">
          <div style="display:flex;font-weight:700;font-size:26px">${esc(name || login)}</div>
          <div style="display:flex;font-size:22px;color:rgba(255,255,255,0.7)">@${esc(login)}</div>
        </div>
      </div>
    </div>
    <div style="display:flex;width:1200px;flex-direction:column;justify-content:center;flex-grow:1;padding:0 64px">
      <div style="display:flex;font-weight:700;font-size:30px;color:${th.key};margin-bottom:18px">${esc(card.eyebrow)}</div>
      ${big}
      <div style="display:flex;font-family:Archivo;font-weight:900;font-size:${titleSize}px;line-height:1.1;margin-top:${card.value ? 14 : 0}px;max-width:1040px">${esc(card.title)}</div>
      ${card.sub ? `<div style="display:flex;font-size:26px;color:rgba(255,255,255,0.72);margin-top:18px;max-width:1000px">${esc(card.sub)}</div>` : ''}
    </div>
    <div style="display:flex;width:1200px;justify-content:space-between;align-items:center;padding:0 64px 40px 64px;font-size:22px;color:rgba(255,255,255,0.7)">
      <div style="display:flex">Rewind your own year in code</div>
      <div style="display:flex;align-items:baseline;color:#fff"><div style="display:flex;font-family:Archivo;font-weight:900;font-size:26px;letter-spacing:0.02em">${esc(site)}</div><div style="display:flex;font-size:25px;color:rgba(255,255,255,0.7)">${esc(domain)}</div></div>
    </div>
  </div>`;
  // Whitespace between tags would become flex items and push the rows off their edges.
  return new ImageResponse(html.replace(/>\s+</g, '><').trim(), { width: 1200, height: 630, fonts, format: 'png' });
}

// ---------- the summary page's preview: the whole summary card, landscape ----------
const rgba = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };
const ALPHA = { '-1': 0.07, 0: 0.14, 1: 0.38, 2: 0.6, 3: 0.82, 4: 1 };

function header({ markUrl, avatar, name, login }) {
  return `<div style="display:flex;width:1200px;justify-content:space-between;align-items:center;padding:40px 64px 0 64px">
      <div style="display:flex;align-items:center">
        <img src="${markUrl}" width="72" height="72"/>
        <div style="display:flex;margin-left:16px;font-family:Archivo;font-weight:900;font-size:26px;letter-spacing:0.02em">GIT REWIND</div>
      </div>
      <div style="display:flex;align-items:center">
        ${avatar ? `<img src="${esc(avatar)}" width="72" height="72" style="border-radius:36px;margin-right:18px"/>` : ''}
        <div style="display:flex;flex-direction:column;align-items:flex-start">
          <div style="display:flex;font-weight:700;font-size:26px">${esc(name || login)}</div>
          <div style="display:flex;font-size:22px;color:rgba(255,255,255,0.7)">@${esc(login)}</div>
        </div>
      </div>
    </div>`;
}

async function drawSummary({ card, th, g1, g2, g3, g4, fonts, login, name, avatar, site, domain, markUrl }) {
  const key = th.key;
  const label = (t) => `<div style="display:flex;font-size:20px;color:${rgba(key, 0.8)};margin-bottom:6px">${esc(t)}</div>`;
  const list = (title, items) => `<div style="display:flex;flex-direction:column;width:330px">${label(title)}${(items.length ? items : ['–']).map((t, i) => `<div style="display:flex;font-weight:700;font-size:24px;line-height:1.3;color:${key}">${i + 1} ${esc(t.length > 22 ? t.slice(0, 21) + '…' : t)}</div>`).join('')}</div>`;
  const stat = (title, value) => `<div style="display:flex;flex-direction:column">${label(title)}<div style="display:flex;font-weight:700;font-size:36px;line-height:1.05;color:${key}">${esc(value)}</div></div>`;
  const pitch = 16, cell = 13;
  // The graph is one SVG image rather than 371 boxes: far less layout work for each preview.
  const gw = card.weeks.length * pitch - (pitch - cell), gh = 7 * pitch - (pitch - cell);
  const rects = card.weeks.map((w, x) => w.map((lv, y) => `<rect x="${x * pitch}" y="${y * pitch}" width="${cell}" height="${cell}" rx="2" fill="${key}" fill-opacity="${ALPHA[lv]}"/>`).join('')).join('');
  const graphSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${gw}" height="${gh}" viewBox="0 0 ${gw} ${gh}">${rects}</svg>`;
  const graph = `<img width="${gw}" height="${gh}" src="data:image/svg+xml;base64,${btoa(graphSvg)}"/>`;
  const html = `
  <div style="display:flex;flex-direction:column;width:1200px;height:630px;background:#1c1c1c;position:relative;font-family:Figtree;color:#fff;overflow:hidden">
    <div style="display:flex;position:absolute;right:-300px;top:-340px;width:820px;height:820px;border-radius:50%;background-image:radial-gradient(circle, ${g4} 0%, ${g3} 22%, ${g2} 45%, ${g1} 62%, rgba(28,28,28,0) 72%)"></div>
    <div style="display:flex;position:absolute;left:0;top:0;width:1200px;height:630px;background-image:linear-gradient(90deg, rgba(28,28,28,0.9) 0%, rgba(28,28,28,0.75) 55%, rgba(28,28,28,0.2) 100%)"></div>
    ${header({ markUrl, avatar, name, login })}
    <div style="display:flex;flex-direction:column;padding:18px 64px 0 64px">
      <div style="display:flex;font-weight:700;font-size:26px;color:${key};margin-bottom:16px">${esc(card.eyebrow)}</div>
      <div style="display:flex">
        ${list('Top languages', card.langs)}
        ${list('Top repos', card.repos)}
        <div style="display:flex;flex-direction:column;width:412px">
          ${label('Dev type')}
          <div style="display:flex;font-family:Archivo;font-weight:900;font-size:36px;line-height:1.1;color:${key}">${esc(card.value)}</div>
        </div>
      </div>
      <div style="display:flex;margin-top:26px;align-items:flex-start">
        <div style="display:flex;flex-direction:column;margin-right:36px">
          ${label(card.graphLabel)}
          ${graph}
        </div>
        <div style="display:flex;flex-direction:column">
          ${stat('Contributions', card.contributions)}
          <div style="display:flex;height:12px"></div>
          ${stat('Longest streak', card.streak)}
        </div>
      </div>
    </div>
    <div style="display:flex;position:absolute;left:0;bottom:0;width:1200px;justify-content:space-between;align-items:center;padding:0 64px 30px 64px;font-size:22px;color:rgba(255,255,255,0.7)">
      <div style="display:flex">Rewind your own year in code</div>
      <div style="display:flex;align-items:baseline;color:#fff"><div style="display:flex;font-family:Archivo;font-weight:900;font-size:26px;letter-spacing:0.02em">${esc(site)}</div><div style="display:flex;font-size:25px;color:rgba(255,255,255,0.7)">${esc(domain)}</div></div>
    </div>
  </div>`;
  return new ImageResponse(html.replace(/>\s+</g, '><').trim(), { width: 1200, height: 630, fonts, format: 'png' });
}
