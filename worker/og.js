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
  const html = `
  <div style="display:flex;flex-direction:column;width:1200px;height:630px;background:#1c1c1c;position:relative;font-family:Figtree;color:#fff;overflow:hidden">
    <div style="display:flex;position:absolute;left:-260px;top:-300px;width:760px;height:760px;border-radius:50%;background-image:radial-gradient(circle, ${g4} 0%, ${g3} 22%, ${g2} 45%, ${g1} 62%, rgba(28,28,28,0) 72%)"></div>
    <div style="display:flex;position:absolute;right:-300px;bottom:-380px;width:820px;height:820px;border-radius:50%;background-image:radial-gradient(circle, ${g3} 0%, ${g2} 30%, ${g1} 55%, rgba(28,28,28,0) 70%)"></div>
    <div style="display:flex;position:absolute;left:0;top:0;width:1200px;height:630px;background-image:linear-gradient(90deg, rgba(28,28,28,0) 0%, rgba(28,28,28,0.55) 38%, rgba(28,28,28,0.75) 60%, rgba(28,28,28,0.3) 100%)"></div>
    <div style="display:flex;width:1200px;justify-content:space-between;align-items:center;padding:48px 64px 0 64px">
      <div style="display:flex;align-items:center">
        <div style="display:flex;align-items:center;justify-content:center;width:84px;height:84px;border-radius:42px;background-image:linear-gradient(105deg, #ffffff 0%, #cfc9fd 35%, #6a5ce0 100%)">
          <img src="${markUrl}" width="58" height="58"/>
        </div>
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
      <div style="display:flex;align-items:baseline;color:#fff"><div style="display:flex;font-family:Archivo;font-weight:900;font-size:26px;letter-spacing:0.02em">${esc(site)}</div><div style="display:flex;font-size:19px;color:rgba(255,255,255,0.55)">${esc(domain)}</div></div>
    </div>
  </div>`;
  // Whitespace between tags would become flex items and push the rows off their edges.
  return new ImageResponse(html.replace(/>\s+</g, '><').trim(), { width: 1200, height: 630, fonts, format: 'png' });
}
