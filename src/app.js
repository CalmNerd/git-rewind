// The app: landing, loading, the story pager, and the share actions.
import { BRAND, YEAR, yearRange } from './config.js';
import { $, esc, ApiError } from './util.js';
import { fetchPublic } from './github/public.js';
import { fetchConnected } from './github/connected.js';
import { fromPublic, fromConnected } from './model.js';
import { publicStory, connectedStory } from './screens.js';
import { downloadCard, shareCard } from './share.js';
import { createSoundtrack, unlockAudio, audioReady } from './sound.js';

const W26 = window.W26;
const RM = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const views = ['landing', 'loading', 'story', 'error'];
let current = null; // { model, pager, sound, stop[] }
let lastRequest = null;

function show(name) {
  for (const v of views) $(`#${v}`).hidden = v !== name;
  document.body.dataset.view = name;
}

// ---------- the 402 x 874 frame, scaled to the window ----------
function fit() {
  for (const el of document.querySelectorAll('.rw-frame')) {
    const s = Math.min(window.innerWidth / 402, window.innerHeight / 874);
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
    history.pushState(null, '', `?u=${encodeURIComponent(u)}`);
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
    history.pushState(null, '', location.pathname);
    start({ mode: 'connected', token: t, reveal: $('#reveal-private').checked });
  });
  $('#token').addEventListener('input', (e) => e.target.setCustomValidity(''));
  $('#demo').addEventListener('click', () => { unlockAudio(); history.pushState(null, '', '?demo=connected'); start({ mode: 'demo', which: 'connected' }); });
}

// ---------- loading and errors ----------
function loading(label) {
  show('loading');
  $('#loading-who').textContent = label;
  $('#loading-step').textContent = 'Starting up';
  const frame = $('#loading .w26-story');
  if (!frame.__art) { frame.__art = W26.FieldArt($('#loading-art'), { kind: 'rings' }); W26.Grain($('#loading .w26-grain')); }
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
      model = fromConnected(raw, { revealPrivate: !!req.reveal });
      shareModel = req.reveal ? fromConnected(raw) : model;
    }
    else {
      const demo = await import('../fixtures/demo.js');
      const range = yearRange(YEAR, new Date(Date.UTC(2026, 11, 9, 12)));
      model = req.which === 'public' ? fromPublic(demo.demoPublicRaw(range)) : fromConnected(demo.demoConnectedRaw(range));
    }
    // Let the loading page breathe for a moment: a rewind should feel like one.
    const wait = RM ? 0 : Math.max(0, 1400 - (performance.now() - t0));
    await new Promise((r) => setTimeout(r, wait));
    play(model, shareModel || model);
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

function play(model, shareModel = model) {
  const pages = model.mode === 'public' ? publicStory(model) : connectedStory(model, shareModel);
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
  const sound = createSoundtrack(model.archetype.id);
  const stops = [];
  let staged = null, hintTimer = 0, hint = null, swiped = false;

  const pager = W26.Pager(pagerEl, {
    onChange(i, el) {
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

  // Back and sound in the top bar.
  const [back, , soundBtn] = bar.el.children;
  back.addEventListener('click', (e) => { e.stopPropagation(); if (pager.index() === 0) { history.pushState(null, '', location.pathname); teardown(); show('landing'); } else pager.prev(); });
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

  // Tap the right two thirds for next, the left third for back, like any story.
  let down = null;
  pagerEl.addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY]; });
  pagerEl.addEventListener('click', (e) => {
    if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 10) return; // that was a swipe
    if (e.target.closest('button, a, input, .w26-cardscene, .w26-topbar, .rw-sharefit, .w26-swipehint')) return;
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
  const sharePage = pagerEl.querySelector('[data-page="share"]');
  sharePage?.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    e.stopPropagation();
    const act = b.dataset.act;
    const label = b.textContent;
    try {
      if (act === 'download') { b.textContent = 'Drawing…'; await downloadCard(shareModel); b.textContent = 'Saved'; }
      if (act === 'share') { b.textContent = 'Drawing…'; const r = await shareCard(shareModel); b.textContent = r === 'downloaded' ? 'Saved' : r === 'shared' ? 'Shared' : label; }
      if (act === 'copy') { await navigator.clipboard.writeText(`${location.origin}${location.pathname}?u=${encodeURIComponent(model.user.login)}`); b.textContent = 'Copied'; }
      if (act === 'replay') { pager.go(0); return; }
      if (act === 'home') { history.pushState(null, '', location.pathname); teardown(); show('landing'); return; }
    } catch (err) {
      console.error(err); b.textContent = 'Try again';
    }
    setTimeout(() => { b.textContent = label; }, 2200);
  });

  current = { model, pager, sound, stop: stops };
  pagerEl.focus({ preventScroll: true });
}

// Shrink [data-fit] text until it fits its box (data-fit holds the smallest size in px). Vertical text checks height.
export function fitText(root) {
  for (const el of root.querySelectorAll('[data-fit]')) {
    el.style.fontSize = ''; el.style.lineHeight = '';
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
  if (q.get('u')) return start({ mode: 'public', login: q.get('u') });
  teardown();
  show('landing');
}

function boot() {
  initLanding();
  $('#error-retry').addEventListener('click', () => (unlockAudio(), lastRequest ? start(lastRequest) : show('landing')));
  $('#error-home').addEventListener('click', () => { history.pushState(null, '', location.pathname); show('landing'); });
  $('#error-token').addEventListener('click', () => { history.pushState(null, '', location.pathname); show('landing'); $('#token-box').hidden = false; $('#token').focus(); });
  window.addEventListener('popstate', route);
  fit();
  route();
}

const ready = document.fonts?.ready || Promise.resolve();
ready.then(boot, boot);
