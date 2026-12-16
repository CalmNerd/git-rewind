// The app: landing, loading, the story pager, and the share actions.
import { BRAND, YEAR, yearRange } from './config.js';
import { $, esc, ApiError } from './util.js';
import { fetchPublic } from './github/public.js';
import { fetchConnected } from './github/connected.js';
import { fromPublic, fromConnected } from './model.js';
import { publicStory, connectedStory } from './screens.js';
import { downloadCard, shareCard, renderShareCard, saveBlob, shareBlob } from './share.js';
import { capturePage } from './capture.js';
import { PUBLIC_PAGES } from './preview.js';
import { initLogoHover } from './logo.js';
import { createSoundtrack, unlockAudio, audioReady } from './sound.js';

const W26 = window.W26;
const RM = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const views = ['landing', 'loading', 'story', 'error'];
let current = null; // { model, pager, sound, stop[] }
let lastRequest = null;

function show(name) {
  const from = document.body.dataset.view;
  for (const v of views) $(`#${v}`).hidden = v !== name;
  document.body.dataset.view = name;
  // Intro to story: the intro stays on top while the first page builds underneath. Its logo sits exactly where
  // the person's photo will be: the logo slides out to the left, then the photo fades in.
  if (from === 'loading' && name === 'story' && !RM) {
    const intro = $('#loading');
    intro.hidden = false;
    intro.classList.add('is-leaving');
    document.body.classList.add('rw-handoff');
    setTimeout(() => { intro.classList.remove('is-leaving'); if (document.body.dataset.view !== 'loading') intro.hidden = true; }, 700);
    setTimeout(() => document.body.classList.remove('rw-handoff'), 800);
  }
}

// ---------- the 402 x 874 frame, scaled to the window ----------
// The story is designed on a 402 x 874 frame. On phones the frame fills the whole screen edge to edge: it is
// scaled to the screen's width, and takes the screen's height, but never less than 800 design pixels (so every
// page still fits when the browser's toolbars shorten the screen; then the frame is a little wider instead).
// On larger screens it is scaled to fit and centred, like a phone on a desk.
const SMALL = 600, MIN_H = 800;
function fit() {
  const w = window.innerWidth, h = window.innerHeight;
  const small = w < SMALL;
  const s = small ? Math.min(w / 402, h / MIN_H) : Math.min(w / 402, h / 874);
  const fw = small ? Math.round(w / s) : 402, fh = small ? Math.round(h / s) : 874;
  document.documentElement.classList.toggle('is-phone', small);
  // The summary card takes what height is left after the title and its buttons: 1.1x on the full 874 frame,
  // a little smaller on short phone frames, so the buttons below it always stay clear.
  document.documentElement.style.setProperty('--rw-card-scale', Math.min(1.1, (fh - 300) / 521.3).toFixed(3));
  for (const el of document.querySelectorAll('.rw-frame')) {
    el.style.width = `${fw}px`;
    el.style.height = `${fh}px`;
    el.style.transform = `translate(-50%, -50%) scale(${s.toFixed(4)})`;
  }
}
window.addEventListener('resize', fit);

// ---------- landing ----------
function initLanding() {
  const art = $('#landing-art');
  W26.FieldArt(art, { kind: 'arcs' });
  W26.Grain($('#landing .w26-grain'));
  W26.Reveal($('#landing'));
  document.title = `${BRAND} ${YEAR}: your year in code`;

  $('#public-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const u = $('#username').value.trim().replace(/^@/, '').replace(/^https?:\/\/github\.com\//, '').split('/')[0];
    if (!/^[a-z\d](?:[a-z\d-]{0,38})$/i.test(u)) { $('#username').setCustomValidity('That does not look like a GitHub username.'); $('#username').reportValidity(); return; }
    unlockAudio();
    history.pushState(null, '', PATH_LINKS ? `/u/${encodeURIComponent(u)}` : `?u=${encodeURIComponent(u)}`);
    start({ mode: 'public', login: u });
  });
  $('#username').addEventListener('input', (e) => e.target.setCustomValidity(''));
  $('#token-toggle').addEventListener('click', () => {
    const box = $('#token-box');
    box.hidden = !box.hidden;
    $('#token-toggle').setAttribute('aria-expanded', String(!box.hidden));
    if (!box.hidden) $('#token').focus();
  });
  $('#token-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const t = $('#token').value.trim();
    if (t.length < 20) { $('#token').setCustomValidity('Paste a GitHub personal access token.'); $('#token').reportValidity(); return; }
    unlockAudio();
    $('#token').value = '';
    history.pushState(null, '', homePath());
    start({ mode: 'connected', token: t });
  });
  $('#token').addEventListener('input', (e) => e.target.setCustomValidity(''));
  $('#demo').addEventListener('click', () => { unlockAudio(); history.pushState(null, '', '?demo=connected'); start({ mode: 'demo', which: 'connected' }); });
}

// ---------- loading and errors ----------
function loading(label) {
  show('loading');
  $('#loading-step').textContent = `Rewinding ${label}`;
  const frame = $('#loading .w26-story');
  // The same field as the first story page, so the background carries straight on.
  if (!frame.__art) { frame.__art = W26.FieldArt($('#loading-art'), { kind: 'arcs' }); W26.Grain($('#loading .w26-grain')); }
  W26.Reveal(frame);
  fit();
}

function fail(err) {
  show('error');
  const e = err instanceof ApiError ? err : new ApiError('Something went wrong while rewinding.');
  if (!(err instanceof ApiError)) console.error(err);
  $('#error-msg').textContent = e.message;
  $('#error-token').hidden = !(e.kind === 'ratelimit' && lastRequest?.mode === 'public');
  const frame = $('#error .w26-story');
  if (!frame.__art) { W26.FieldArt($('#error-art'), { kind: 'blobs' }); W26.Grain($('#error .w26-grain')); }
  W26.Reveal(frame);
  fit();
}

// ---------- run ----------
async function start(req) {
  lastRequest = req;
  teardown();
  const label = req.mode === 'public' ? `@${req.login}` : req.mode === 'demo' ? 'the demo' : 'your account';
  loading(label);
  const step = (s) => { $('#loading-step').textContent = s; };
  try {
    let model, shareModel;
    const t0 = performance.now();
    if (req.mode === 'public') model = fromPublic(await fetchPublic(req.login, { year: YEAR, onStep: step }));
    else if (req.mode === 'connected') {
      const raw = await fetchConnected(req.token, { year: YEAR, onStep: step });
      // The story keeps both forms of private names and starts with them hidden; the toggle on the pages
      // switches them. Share cards and downloads use the fully masked model.
      model = fromConnected(raw, { revealPrivate: true });
      shareModel = fromConnected(raw);
    }
    else {
      const demo = await import('../fixtures/demo.js');
      const range = yearRange(YEAR, new Date(Date.UTC(2026, 11, 9, 12)));
      if (req.which === 'public') model = fromPublic(demo.demoPublicRaw(range));
      else { const raw = demo.demoConnectedRaw(range); model = fromConnected(raw, { revealPrivate: true }); shareModel = fromConnected(raw); }
    }
    // Let the loading page breathe for a moment: a rewind should feel like one.
    const wait = RM ? 0 : Math.max(0, 1400 - (performance.now() - t0));
    await new Promise((r) => setTimeout(r, wait));
    play(model, shareModel || model, req.page);
  } catch (err) {
    fail(err);
  }
}

function teardown() {
  if (!current) return;
  current.sound?.stop();
  current.stop.forEach((f) => f());
  $('#pager').innerHTML = '';
  current = null;
}

function play(model, shareModel = model, startId = null) {
  const pages = model.mode === 'public' ? publicStory(model) : connectedStory(model, shareModel);
  // Downloads are rebuilt from the masked model, so a page image never carries private names.
  const safePages = shareModel === model ? pages : connectedStory(shareModel, shareModel);
  const pagerEl = $('#pager');
  pagerEl.innerHTML = pages.map((p) => p.html).join('');
  window.__rewind = { model, pages: pages.map((p) => p.id) }; // handy for tests and debugging
  show('story');
  fit();
  W26.mount(pagerEl);
  fitText(pagerEl);
  document.fonts?.ready.then(() => fitText(pagerEl));
  const sections = [...pagerEl.querySelectorAll(':scope > .w26-story')];
  const bar = W26.TopBar();
  pagerEl.appendChild(bar.el);
  const sound = createSoundtrack('default'); // one soundtrack for every story, in both modes
  const stops = [];
  let staged = null, hintTimer = 0, hint = null, swiped = false;

  addShareControls(sections, model);
  const startAt = Math.max(0, pages.findIndex((p) => p.id === startId));
  const pager = W26.Pager(pagerEl, {
    start: startAt,
    onChange(i, el) {
      closeMenus(pagerEl);
      const spec = pages[i];
      if (spec.now) bar.nowPlaying.open(spec.now[0], spec.now[1]); else bar.nowPlaying.close();
      if (staged) { staged.stop(); staged = null; }
      const n = el.querySelector('[data-rw-staged]');
      if (n) { n.textContent = '0'; setTimeout(() => { if (pager.index() === i) staged = stagedCount(n); }, RM ? 0 : 200); }
      if (i > 0) { swiped = true; hideHint(); }
      document.querySelector('#story').dataset.page = spec.id;
      if (spec.id === 'share') el.querySelectorAll('.w26-sharecard canvas[data-w26-field]').forEach((c) => c.__w26?.redraw?.());
    },
  });

  // Private names: one switch, mirrored on every page that has one. On at the start of every story.
  pagerEl.classList.add('show-private');
  pagerEl.addEventListener('change', (e) => {
    if (!e.target.matches('[data-private-toggle]')) return;
    const on = e.target.checked;
    pagerEl.classList.toggle('show-private', on);
    pagerEl.querySelectorAll('[data-private-toggle]').forEach((c) => { c.checked = on; });
  });

  // Back, the logo (home) and sound in the top bar.
  const [back, slot, soundBtn] = bar.el.children;
  slot.innerHTML = `<span class="rw-topbrand"><span class="rw-mark" aria-hidden="true"></span>${BRAND}</span>`;
  slot.style.cursor = 'pointer';
  slot.setAttribute('role', 'link'); slot.setAttribute('aria-label', 'Home'); slot.tabIndex = 0;
  const goHome = (e) => { e.stopPropagation(); history.pushState(null, '', homePath()); teardown(); show('landing'); };
  slot.addEventListener('click', goHome);
  slot.addEventListener('keydown', (e) => { if (e.key === 'Enter') goHome(e); });
  back.addEventListener('click', (e) => { e.stopPropagation(); if (pager.index() === 0) { history.pushState(null, '', homePath()); teardown(); show('landing'); } else pager.prev(); });
  soundBtn.setAttribute('aria-label', 'Your coding soundtrack');
  // Sound is on by default. If the browser has not let audio start yet (a story opened from a link), the first
  // tap, swipe or key press starts it, unless that tap was on the sound button itself.
  const showSound = (on) => { soundBtn.classList.toggle('is-on', on); soundBtn.setAttribute('aria-pressed', String(on)); };
  let wantSound = true;
  soundBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    wantSound = soundBtn.getAttribute('aria-pressed') !== 'true';
    unlockAudio();
    showSound(wantSound ? sound.set(true) : sound.set(false));
  });
  if (audioReady()) showSound(sound.set(true));
  else {
    showSound(true);
    const kick = (e) => {
      if (e.target.closest && e.target.closest('.w26-topbar .w26-iconbtn:last-child')) { cleanup(); return; }
      cleanup();
      unlockAudio();
      if (wantSound) showSound(sound.set(true));
    };
    const cleanup = () => { window.removeEventListener('pointerdown', kick, true); window.removeEventListener('keydown', kick, true); };
    window.addEventListener('pointerdown', kick, true);
    window.addEventListener('keydown', kick, true);
    stops.push(cleanup);
  }

  // Wheel and trackpad: one gesture moves one page. A gesture is a burst of wheel events; the next one counts only
  // after 260 ms of quiet and once the push has finished, so inertia never skips pages.
  let wheelQuiet = 0, wheelBusy = false, lastStep = 0;
  const onWheel = (e) => {
    if (document.body.dataset.view !== 'story') return;
    e.preventDefault(); e.stopPropagation();
    clearTimeout(wheelQuiet);
    wheelQuiet = setTimeout(() => { wheelBusy = false; }, 260);
    if (wheelBusy || Math.abs(e.deltaY) < 6 || performance.now() - lastStep < 500) return;
    wheelBusy = true; lastStep = performance.now();
    if (e.deltaY > 0) pager.next(); else pager.prev();
  };
  const frame = pagerEl.parentNode;
  frame.addEventListener('wheel', onWheel, { capture: true, passive: false });
  stops.push(() => frame.removeEventListener('wheel', onWheel, { capture: true }));

  // Tap the right two thirds for next, the left third for back, like any story.
  let down = null;
  pagerEl.addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY]; });
  pagerEl.addEventListener('click', (e) => {
    if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 10) return; // that was a swipe
    if (e.target.closest('button, a, input, label, .w26-cardscene, .w26-topbar, .rw-sharefit, .w26-swipehint, .rw-menu, .rw-sharectl, .w26-controls > *')) return;
    const r = pagerEl.getBoundingClientRect();
    if (e.clientX - r.left < r.width / 3) pager.prev(); else pager.next();
  });
  const onKey = (e) => {
    if (document.body.dataset.view !== 'story') return;
    if (e.key === 'ArrowRight' || e.key === ' ') { e.preventDefault(); pager.next(); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); pager.prev(); }
    if (e.key === 'Escape') { teardown(); show('landing'); }
  };
  document.addEventListener('keydown', onKey);
  stops.push(() => document.removeEventListener('keydown', onKey));

  // One swipe hint on the first page only.
  function hideHint() { clearTimeout(hintTimer); if (hint) { hint.classList.remove('is-in'); const h = hint; setTimeout(() => h.remove(), 300); hint = null; } }
  hintTimer = setTimeout(() => {
    if (swiped || pager.index() !== 0) return;
    hint = document.createElement('div');
    hint.className = 'w26-swipehint';
    hint.innerHTML = `<div class="w26-swipehint__touch">${W26.icons.hand}</div><p>Tap or swipe up for more</p>`;
    hint.addEventListener('click', (e) => { e.stopPropagation(); hideHint(); pager.next(); });
    pagerEl.appendChild(hint);
    requestAnimationFrame(() => hint && hint.classList.add('is-in'));
  }, RM ? 1500 : 6400);
  stops.push(() => clearTimeout(hintTimer));

  // Share page actions.
  // The share corner on every page: Download this page, Copy link, Share.
  pagerEl.addEventListener('click', async (e) => {
    // Anywhere on the share corner (icon, its label, the space around them) toggles the menu.
    const inMenu = e.target.closest('.rw-menu');
    const corner = !inMenu && e.target.closest('.rw-sharectl');
    if (corner && !corner.closest('.w26-controls.is-in')) { e.stopPropagation(); return; } // not shown yet
    const btn = corner ? corner.querySelector(':scope > .w26-iconbtn') : null;
    const item = e.target.closest('.rw-menu [data-menu]');
    if (!btn && !item && !e.target.closest('.rw-menu')) { closeMenus(pagerEl); return; }
    e.stopPropagation();
    if (btn) { const menu = btn.parentNode.querySelector('.rw-menu'); const open = menu.hidden; closeMenus(pagerEl); menu.hidden = !open; btn.setAttribute('aria-expanded', String(open)); return; }
    if (!item) return;
    const id = pages[pager.index()].id, act = item.dataset.menu, label = item.textContent;
    const name = `git-rewind-${model.year}-${model.user.login}-${id}.png`;
    try {
      if (act === 'copy') {
        await navigator.clipboard.writeText(linkFor(model, id));
        item.textContent = 'Link copied';
      } else if (act === 'preview') {
        item.textContent = 'Fetching…';
        item.textContent = await downloadPreview(model, id) ? 'Saved' : 'Not ready, try again';
      } else {
        item.textContent = 'Drawing…';
        const blob = id === 'share' ? await new Promise((r) => renderShareCard(shareModel).then((c) => c.toBlob(r, 'image/png')))
          : await capturePage(safePages.find((p) => p.id === id).html, { fitText, user: shareModel.user });
        if (act === 'download') { saveBlob(blob, name); item.textContent = 'Saved'; }
        else { const r = await shareBlob(blob, name, `My ${model.year} in code.`); item.textContent = r === 'shared' ? 'Shared' : r === 'downloaded' ? 'Saved' : label; }
      }
    } catch (err) { console.error(err); item.textContent = 'Try again'; }
    setTimeout(() => { item.textContent = label; closeMenus(pagerEl); }, 1400);
  }, true);

  const sharePage = pagerEl.querySelector('[data-page="share"]');
  sharePage?.addEventListener('click', async (e) => {
    const hit = e.target.closest('[data-act]');
    if (!hit) { const dl = sharePage.querySelector('.rw-dlmenu'); if (dl) dl.hidden = true; return; }
    e.stopPropagation();
    const act = hit.dataset.act;
    // A choice in the Download menu reports its progress on the Download button itself.
    const b = act.startsWith('dl-') ? sharePage.querySelector('[data-act="download"]') : hit;
    const label = b.textContent;
    try {
      const dlMenu = sharePage.querySelector('.rw-dlmenu');
      if (act === 'download' && dlMenu) { const open = dlMenu.hidden; dlMenu.hidden = !open; b.setAttribute('aria-expanded', String(open)); return; }
      if (dlMenu) { dlMenu.hidden = true; sharePage.querySelector('[data-act="download"]').setAttribute('aria-expanded', 'false'); }
      if (act === 'download' || act === 'dl-page') { b.textContent = 'Drawing…'; await downloadCard(shareModel); b.textContent = 'Saved'; }
      if (act === 'dl-preview') { b.textContent = 'Fetching…'; b.textContent = await downloadPreview(model, 'share') ? 'Saved' : 'Not ready, try again'; }
      if (act === 'share') { b.textContent = 'Drawing…'; const r = await shareCard(shareModel); b.textContent = r === 'downloaded' ? 'Saved' : r === 'shared' ? 'Shared' : label; }
      if (act === 'copy') { await navigator.clipboard.writeText(linkFor(model, 'share')); b.textContent = 'Copied'; } // the summary's own link: its preview is the summary card
      if (act === 'replay') { pager.go(0); return; }
      if (act === 'home') { history.pushState(null, '', homePath()); teardown(); show('landing'); return; }
    } catch (err) {
      console.error(err); b.textContent = 'Try again';
    }
    setTimeout(() => { b.textContent = label; }, 2200);
  });

  current = { model, pager, sound, stop: stops };
  pagerEl.focus({ preventScroll: true });
}

const SHARE_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V3.2M6.8 8.4 12 3.2l5.2 5.2M5 12.5v7.3h14v-7.3"/></svg>';

// A public story links to itself (and the page); a connected story is private, so its link is the site.
// The landing's "N visits and counting" line, when the Worker keeps counts. Hidden otherwise.
async function showCount() {
  if (!PATH_LINKS) return;
  try {
    const r = await fetch('/api/stats');
    if (!r.ok) return;
    const { visits } = await r.json();
    if (!(visits > 0)) return;
    const el = $('#rw-count');
    el.querySelector('b').textContent = visits.toLocaleString('en-US');
    el.querySelector('.rw-count__t > span').textContent = visits === 1 ? 'visit and counting' : 'visits and counting';
    el.hidden = false;
    requestAnimationFrame(() => el.classList.add('is-in'));
  } catch { /* no counter: no line */ }
}

const homePath = () => location.pathname.replace(/\/u\/.*$/, '/');

// Where the Worker runs, links are /u/<login>/<page>, which carry a preview image of that page; elsewhere ?u=&p=.
const PATH_LINKS = document.querySelector('meta[name="rw-links"]')?.content === 'path';
function linkFor(model, pageId) {
  const base = PATH_LINKS ? `${location.origin}/` : `${location.origin}${homePath()}`;
  if (model.mode !== 'public') return base;
  const page = pageId && pageId !== 'opening' ? pageId : '';
  if (PATH_LINKS) return `${base}u/${encodeURIComponent(model.user.login)}${page ? `/${page}` : ''}`;
  return `${base}?u=${encodeURIComponent(model.user.login)}${page ? `&p=${encodeURIComponent(page)}` : ''}`;
}

// The link preview image of a page (the card a shared link unfurls with) exists for public stories where the
// Worker runs: /og/<login>/<page>.png. It shows public data only.
function hasPreview(model, pageId) {
  return PATH_LINKS && model.mode === 'public' && PUBLIC_PAGES.includes(pageId);
}
async function downloadPreview(model, pageId) {
  const login = model.user.login.toLowerCase();
  const res = await fetch(`/og/${encodeURIComponent(login)}/${pageId}.png`);
  // When the preview can't be drawn the Worker answers with the site's generic image: not worth saving.
  if (!res.ok || !(res.headers.get('content-type') || '').includes('png')) return false;
  saveBlob(await res.blob(), `git-rewind-${model.year}-${model.user.login}-${pageId}-preview.png`);
  return true;
}

function addShareControls(sections, model) {
  const canShare = !!navigator.share;
  for (const s of sections) {
    if (s.dataset.page === 'share') continue; // the summary card has its own Download, Share and Copy link
    let row = s.querySelector('.w26-controls');
    if (!row) { row = document.createElement('div'); row.className = 'w26-controls is-in'; s.appendChild(row); }
    // The private-names switch lives in the footer line, centred between Next and Share.
    const toggle = s.querySelector('.w26-story__body .rw-privtoggle');
    if (toggle) row.appendChild(toggle);
    const ctl = document.createElement('div');
    ctl.className = 'rw-sharectl';
    ctl.innerHTML = `<span class="w26-next__label">Share</span><button class="w26-iconbtn" aria-label="Share this page" aria-haspopup="menu" aria-expanded="false">${SHARE_ICON}</button>
      <div class="rw-menu" role="menu" hidden>
        <button role="menuitem" data-menu="download">Download this page</button>
        ${hasPreview(model, s.dataset.page) ? '<button role="menuitem" data-menu="preview">Download link preview</button>' : ''}
        <button role="menuitem" data-menu="copy">${model.mode === 'public' ? 'Copy link to this page' : 'Copy link to the site'}</button>
        ${canShare ? '<button role="menuitem" data-menu="share">Share…</button>' : ''}
      </div>`;
    row.appendChild(ctl);
  }
}
function closeMenus(root) {
  root.querySelectorAll('.rw-menu').forEach((m) => { m.hidden = true; });
  root.querySelectorAll('.rw-sharectl > .w26-iconbtn').forEach((b) => b.setAttribute('aria-expanded', 'false'));
}

// Shrink [data-fit] text until it fits its box (data-fit holds the smallest size in px). Vertical text checks height.
export function fitText(root) {
  for (const el of root.querySelectorAll('[data-fit]')) {
    // Start from the size the page asked for (inline or stylesheet), never from an earlier fit.
    if (el.dataset.fs0 == null) { el.dataset.fs0 = el.style.fontSize; el.dataset.lh0 = el.style.lineHeight; }
    el.style.fontSize = el.dataset.fs0; el.style.lineHeight = el.dataset.lh0;
    const cs = getComputedStyle(el);
    const vertical = cs.writingMode.startsWith('vertical');
    const ratio = parseFloat(cs.lineHeight) / parseFloat(cs.fontSize) || 1.2;
    const min = +el.dataset.fit || 10;
    const over = () => (vertical ? el.scrollHeight > el.clientHeight + 1 : el.scrollWidth > el.clientWidth + 1);
    let size = parseFloat(cs.fontSize), guard = 80;
    while (over() && size > min && guard--) {
      size = Math.max(min, size - 1);
      el.style.fontSize = size + 'px';
      el.style.lineHeight = (size * ratio).toFixed(1) + 'px';
    }
  }
}

// The big total counts in four stages with praise words, scaled from the study's minutes page.
function stagedCount(el) {
  const n = +el.dataset.rwStaged;
  const block = el.closest('.w26-count');
  block.removeAttribute('data-theme'); block.style.color = '';
  const e1 = W26.ease.count;
  return W26.CountUp(el, {
    stages: [
      { at: 0, to: Math.round(n * 0.04), dur: 1690, ease: e1 },
      { at: 2000, to: Math.round(n * 0.15), dur: 700, ease: e1 },
      { at: 3000, to: Math.round(n * 0.45), dur: 680, ease: e1 },
      { at: 4000, to: n, dur: 2000, ease: e1 },
    ],
    tiers: [
      { at: 0, label: 'Warming up', color: 'var(--tier-1)' },
      { at: 1000, label: 'Busy', color: 'var(--tier-2)' },
      { at: 2000, label: 'Prolific', theme: 'lilac' },
      { at: 3000, label: n >= 1000 ? 'Unstoppable' : 'Locked in', theme: 'lime' },
    ],
  });
}

// ---------- boot ----------
function route() {
  const q = new URLSearchParams(location.search);
  if (q.get('demo')) return start({ mode: 'demo', which: q.get('demo') === 'public' ? 'public' : 'connected' });
  if (q.get('u')) return start({ mode: 'public', login: q.get('u'), page: q.get('p') });
  const pretty = location.pathname.match(/\/u\/([^/]+)(?:\/([a-z]+))?\/?$/);
  if (pretty) return start({ mode: 'public', login: decodeURIComponent(pretty[1]), page: pretty[2] || null });
  teardown();
  show('landing');
}

function boot() {
  initLanding();
  initLogoHover();
  showCount();
  $('#error-retry').addEventListener('click', () => (unlockAudio(), lastRequest ? start(lastRequest) : show('landing')));
  $('#error-home').addEventListener('click', () => { history.pushState(null, '', homePath()); show('landing'); });
  $('#error-token').addEventListener('click', () => { history.pushState(null, '', homePath()); show('landing'); $('#token-box').hidden = false; $('#token').focus(); });
  window.addEventListener('popstate', route);
  fit();
  route();
}

const ready = document.fonts?.ready || Promise.resolve();
ready.then(boot, boot);
