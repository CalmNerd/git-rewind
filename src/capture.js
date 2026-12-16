// Download any story page as an image. The page is rebuilt off screen from the masked model (so private names
// never leave the browser, even when the person chose to see them), set to its final frame with no chrome,
// given the person's photo and @username at the top and the logo-and-site-name footer, and rendered at 1005 x 2185 (2.5x the 402 x 874 frame).
import { domToBlob } from '../assets/vendor/modern-screenshot/index.mjs';
import { siteParts } from './config.js';
import { fmt, sized } from './util.js';

const SCALE = 2.5;

function stage() {
  let s = document.getElementById('rw-capture');
  if (!s) {
    s = document.createElement('div');
    s.id = 'rw-capture';
    s.className = 'rw-capture';
    s.setAttribute('aria-hidden', 'true');
    document.body.appendChild(s);
  }
  s.innerHTML = '';
  return s;
}

function waitImages(root) {
  return Promise.all([...root.querySelectorAll('img')].map((img) => (img.complete && img.naturalWidth ? null
    : new Promise((r) => { img.addEventListener('load', r, { once: true }); img.addEventListener('error', r, { once: true }); setTimeout(r, 4000); }))));
}

export async function capturePage(html, { fitText, user } = {}) {
  const s = stage();
  s.innerHTML = html;
  const page = s.querySelector('.w26-story');
  page.classList.add('is-capture');
  window.W26.Story(page);
  // Final frame: everything revealed, every count at its total.
  page.querySelectorAll('[data-reveal]').forEach((el) => el.classList.add('is-in'));
  page.querySelectorAll('[data-w26-count]').forEach((el) => { el.textContent = fmt(+el.getAttribute('data-w26-count')); });
  page.querySelectorAll('[data-rw-staged]').forEach((el) => { el.textContent = fmt(+el.dataset.rwStaged); const l = el.closest('.w26-count')?.querySelector('[data-count-label]'); if (l) l.textContent = +el.dataset.rwStaged >= 1000 ? 'Unstoppable' : 'Locked in'; });
  page.querySelectorAll('.w26-card').forEach((c) => c.removeAttribute('data-depth'));
  const foot = document.createElement('div');
  foot.className = 'rw-capfoot';
  foot.innerHTML = '<span class="rw-mark rw-mark--disc"></span><span class="rw-capfoot__name"></span>';
  const [site, domain] = siteParts();
  foot.lastChild.innerHTML = '<b></b><small></small>';
  foot.lastChild.firstChild.textContent = site; foot.lastChild.lastChild.textContent = domain;
  page.appendChild(foot);
  // Whose year this is: the GitHub photo and @username, where the story's top bar sits on screen.
  if (user?.login) {
    const head = document.createElement('div');
    head.className = 'rw-caphead';
    if (user.avatar) {
      const img = document.createElement('img');
      img.crossOrigin = 'anonymous'; img.alt = ''; img.src = sized(user.avatar, 96);
      head.appendChild(img);
    }
    const name = document.createElement('span');
    name.textContent = `@${user.login}`;
    head.appendChild(name);
    page.appendChild(head);
  }
  page.querySelectorAll('.w26-grain').forEach((g) => window.W26.Grain(g));
  if (fitText) fitText(page);
  await document.fonts.ready;
  await waitImages(page);
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  try {
    return await domToBlob(page, { scale: SCALE, width: 402, height: 874, backgroundColor: '#1c1c1c', type: 'image/png' });
  } finally {
    s.innerHTML = '';
  }
}
