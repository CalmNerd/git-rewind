// "Download link preview": draws a page's link preview card (1200 x 630) in the browser, from the same layout the
// Worker uses for the og:image (src/ogcard.js). No request goes to the Worker, and only the masked model is drawn.
import { domToBlob } from '../assets/vendor/modern-screenshot/index.mjs';
import { cardHTML } from './ogcard.js';
import { previewFor } from './preview.js';
import { SITE_NAME } from './config.js';
import { sized } from './util.js';

export async function renderPreview(m, pageId) {
  const stage = document.createElement('div');
  stage.className = 'rw-ogstage';
  stage.setAttribute('aria-hidden', 'true');
  stage.innerHTML = cardHTML({
    card: previewFor(m, pageId),
    login: m.user.login,
    name: m.user.name,
    avatar: m.user.avatar ? sized(m.user.avatar, 144) : null,
    site: SITE_NAME || location.host,
    markUrl: new URL('../assets/mark-static.svg', import.meta.url).href,
  });
  document.body.appendChild(stage);
  try {
    const card = stage.firstElementChild;
    await document.fonts.ready;
    await Promise.all([...card.querySelectorAll('img')].map((img) => (img.complete ? null
      : new Promise((r) => { img.onload = img.onerror = r; setTimeout(r, 4000); }))));
    return await domToBlob(card, { width: 1200, height: 630, scale: 1, backgroundColor: '#1c1c1c', type: 'image/png' });
  } finally {
    stage.remove();
  }
}
