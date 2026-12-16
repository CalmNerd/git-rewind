// Draws one page's preview card (1200 x 630) for link previews on X, LinkedIn, Slack and the rest.
// The layout lives in src/ogcard.js, shared with the browser's "Download link preview".
import { ImageResponse } from 'workers-og';
import { cardHTML } from '../src/ogcard.js';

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

export async function drawCard(opts) {
  const fonts = await loadFonts();
  return new ImageResponse(cardHTML(opts), { width: 1200, height: 630, fonts, format: 'png' });
}
