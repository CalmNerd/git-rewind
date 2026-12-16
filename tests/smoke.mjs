// End-to-end smoke test. Serves nothing itself: run a static server at the repo root first, e.g.
//   python3 -m http.server 8765   then   node tests/smoke.mjs [http://localhost:8765]
// GitHub is mocked with the demo fixtures in their real API shapes, so this exercises the network layer too.
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const BASE = process.argv[2] || 'http://localhost:8765';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const demo = await import(pathToFileURL(path.join(root, 'fixtures/demo.js')).href);
const { yearRange } = await import(pathToFileURL(path.join(root, 'src/config.js')).href);

let failures = 0;
const ok = (cond, msg) => { console.log(`${cond ? 'ok  ' : 'FAIL'} ${msg}`); if (!cond) failures++; };
const AVATAR = `${BASE}/assets/demo-avatar.svg`;

async function mockGitHub(page, { status = 200 } = {}) {
  const raw = demo.demoPublicRaw(yearRange(2026));
  raw.user.avatar_url = AVATAR;
  const seen = [];
  await page.route('https://api.github.com/**', async (route) => {
    const req = route.request(), url = new URL(req.url());
    seen.push(url.pathname + url.search);
    const json = (body, s = 200, headers = {}) => route.fulfill({ status: s, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', ...headers }, body: JSON.stringify(body) });
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'POST' } });
    if (status !== 200) return json({ message: 'nope' }, status, { 'x-ratelimit-reset': String(Math.floor(Date.now() / 1000) + 600) });
    if (url.pathname === '/graphql') {
      const body = JSON.parse(req.postData());
      if (req.headers().authorization !== 'bearer ghp_testtoken_abcdefghijklmnop') return json({ message: 'Bad credentials' }, 401);
      if (body.query.includes('history(')) {
        const times = demo.demoCommitTimes(), out = {};
        Object.keys(body.query.match(/r\d+:/g).reduce((a, k) => ({ ...a, [k.slice(0, -1)]: 1 }), {})).forEach((k, i) => { out[k] = { defaultBranchRef: { target: { history: { nodes: times.slice(i * 76, i * 76 + 76).map((t) => ({ committedDate: t })) } } } }; });
        return json({ data: out });
      }
      if (body.query.includes('repositoriesContributedTo')) { const v = demo.demoGraphQLViewer(); v.avatarUrl = AVATAR; return json({ data: { viewer: v } }); }
      return json({ data: { viewer: { contributionsCollection: demo.demoPrev() } } });
    }
    if (url.pathname === `/users/${demo.DEMO_LOGIN}`) return json(raw.user);
    if (url.pathname.startsWith('/users/nobody')) return json({ message: 'Not Found' }, 404);
    if (url.pathname === `/users/${demo.DEMO_LOGIN}/repos`) return json(url.searchParams.get('page') === '1' ? raw.repos : []);
    if (url.pathname === `/users/${demo.DEMO_LOGIN}/events/public`) return json(url.searchParams.get('page') === '1' ? raw.events : []);
    if (url.pathname === '/search/issues') {
      const q = url.searchParams.get('q');
      const n = q.includes('2025-01-01') ? raw.search.prsPrev : q.includes('is:merged') ? raw.search.prsMerged : q.includes('-user:') ? raw.search.prsExternal : q.includes('type:issue') ? raw.search.issues : raw.search.prs;
      return json({ total_count: n, items: [] });
    }
    return json({ message: 'unmocked ' + url.pathname }, 404);
  });
  await page.route('https://github-contributions-api.jogruber.de/**', (route) => route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ total: {}, contributions: (new URL(route.request().url()).searchParams.get('y') === '2025' ? raw.prevCalendar : raw.calendar).map((d) => ({ ...d, level: 0 })) }) }));
  return seen;
}

const browser = await chromium.launch();
async function newPage(opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: 430, height: 932 }, acceptDownloads: true, reducedMotion: 'reduce', ...opts });
  const page = await ctx.newPage();
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(e.message));
  return page;
}

// 1. Public mode through the landing form.
{
  const page = await newPage();
  const seen = await mockGitHub(page);
  await page.goto(BASE + '/');
  await page.fill('#username', '@' + demo.DEMO_LOGIN);
  await page.click('#public-form button[type=submit]');
  await page.waitForFunction(() => window.__rewind, null, { timeout: 15000 });
  const r = await page.evaluate(() => ({ pages: window.__rewind.pages, m: window.__rewind.model }));
  ok(r.pages.length === 15, `public story has 14 pages + share (got ${r.pages.length}: ${r.pages.join(', ')})`);
  ok(r.m.totals.contributions === demo.demoCalendar().filter((d) => d.date <= r.m.derived.days.at(-1).date).reduce((a, d) => a + d.count, 0), 'public contributions come from the calendar');
  ok(r.m.totals.prs === 84 && r.m.stars.total === 3150, 'public PRs and stars come from search and repos');
  ok(!seen.some((s) => s.includes('graphql')), 'public mode never calls GraphQL');
  ok(r.m.prev && r.m.prev.contributions > 0 && r.m.prev.prs === 51, 'public 2025 vs 2026 comes from last year\'s calendar and search');
  ok(r.pages.includes('wild') && r.pages.includes('twist') && r.pages.includes('hours'), 'public mode has the comparison, plot twist and rhythm pages');
  ok(!(await page.$('.w26-nowplaying:not(.is-closed)')) && !(await page.$('#pager .w26-ranklist .w26-eq')), 'no music player UI in the story');
  ok(new URL(page.url()).searchParams.get('u') === demo.DEMO_LOGIN, 'public story is linkable with ?u=');
  await page.waitForTimeout(700);
  await page.mouse.move(200, 400);
  for (let i = 0; i < 40; i++) { await page.mouse.wheel(0, 60 - i); await page.waitForTimeout(20); }
  await page.waitForTimeout(500);
  ok(await page.evaluate(() => document.querySelector('#story').dataset.page) === r.pages[1], 'one trackpad gesture moves exactly one page');
  await page.click('.w26-topbar__slot');
  ok(await page.evaluate(() => document.body.dataset.view) === 'landing', 'the top logo goes home');
  await page.goBack(); await page.waitForFunction(() => window.__rewind && document.body.dataset.view === 'story', null, { timeout: 15000 });
  await page.waitForTimeout(300);
  for (let i = 1; i < r.pages.length; i++) await page.keyboard.press('ArrowRight');
  await page.waitForTimeout(600);
  ok(await page.evaluate(() => document.querySelector('#story').dataset.page) === 'share', 'arrow keys reach the share page');
  ok((await page.$$('#pager > section[data-page=share] .rw-sharectl')).length === 0 && (await page.$$('#pager .rw-sharectl')).length === r.pages.length - 1, 'every page but the summary card has the share corner');
  // Download opens a menu: this page (the card) or its link preview.
  await page.click('[data-act=download]');
  ok(await page.isVisible('.rw-dlmenu [data-act=dl-preview]'), 'download offers the link preview too');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('[data-act=dl-page]')]);
  ok(dl.suggestedFilename() === `git-rewind-2026-${demo.DEMO_LOGIN}.png`, `download is named ${dl.suggestedFilename()}`);
  const file = await dl.path();
  const { size } = await import('node:fs').then((fs) => fs.statSync(file));
  ok(size > 50000, `downloaded card is a real PNG (${size} bytes)`);
  await dl.saveAs('/tmp/rewind-card.png');
  ok(page.errors.length === 0, 'no page errors in public mode ' + page.errors.join(' | '));
}

// 2. Connected mode with a token; private names never reach the DOM.
{
  const page = await newPage();
  const seen = await mockGitHub(page);
  await page.goto(BASE + '/');
  await page.click('#token-toggle');
  await page.fill('#token', 'ghp_testtoken_abcdefghijklmnop');
  await page.click('#token-form button[type=submit]');
  await page.waitForFunction(() => window.__rewind, null, { timeout: 15000 });
  const r = await page.evaluate(() => ({ pages: window.__rewind.pages, m: window.__rewind.model, html: [...document.querySelectorAll('#pager > section')].map((s) => { s.style.transform = 'none'; const t = s.innerText; s.style.transform = ''; return t; }).join('\n') }));
  ok(r.pages.length === 15, `connected story has 14 pages + share (got ${r.pages.length}: ${r.pages.join(', ')})`);
  ok(r.html.includes('billing-core'), 'private repo names show in the story by default');
  ok(r.m.hours && r.m.hours.samples > 300, 'coding hours come from commit history');
  ok(r.m.prev && r.m.prev.contributions > 0, '2025 comparison loaded');
  ok(!new URL(page.url()).search.includes('ghp_'), 'token never lands in the URL');
  ok(!(await page.evaluate(() => JSON.stringify(localStorage) + JSON.stringify(sessionStorage) + document.cookie)).includes('ghp_'), 'token is not stored');
  ok(seen.filter((s) => s.startsWith('/graphql')).length === 3, 'three GraphQL calls (year, last year, hours)');
  ok(page.errors.length === 0, 'no page errors in connected mode ' + page.errors.join(' | '));
}

// 2b. Private names show in the person's own story, never on the share card.
{
  const page = await newPage();
  await mockGitHub(page);
  await page.goto(BASE + '/');
  await page.click('#token-toggle');
  await page.fill('#token', 'ghp_testtoken_abcdefghijklmnop');
  await page.click('#token-form button[type=submit]');
  await page.waitForFunction(() => window.__rewind, null, { timeout: 15000 });
  ok(!(await page.$('#reveal-private')), 'the private-names switch is not on the token form');
  ok(await page.evaluate(() => [...document.querySelectorAll('[data-private-toggle]')].every((c) => c.checked)), 'the switch starts on');
  const storyText = () => page.evaluate(() => [...document.querySelectorAll('#pager > .w26-story:not([data-page=share])')].map((e) => { e.style.transform = 'none'; const t = e.innerText; e.style.transform = ''; return t; }).join(''));
  await page.evaluate(() => { const c = document.querySelector('[data-private-toggle]'); c.click(); });
  ok(await page.evaluate(() => [...document.querySelectorAll('[data-private-toggle]')].every((c) => !c.checked)), 'the switch on one page flips it on every page');
  const off = await storyText();
  ok(!/billing-core|acme-inc|secret-side-project|Secret billing/.test(off) && off.includes('A private repo'), 'switched off: private names are masked in the story');
  await page.evaluate(() => { const c = document.querySelector('[data-private-toggle]'); c.click(); });
  const r = await page.evaluate(() => ({
    story: [...document.querySelectorAll('#pager > .w26-story:not([data-page=share])')].map((e) => { e.style.transform = 'none'; const t = e.innerText; e.style.transform = ''; return t; }).join(''),
    card: document.querySelector('[data-page=share]').innerHTML,
  }));
  ok(r.story.includes('billing-core'), 'switched on: private repo names show in the story');
  ok(!/billing-core|acme-inc|secret-side-project|Secret billing/.test(r.card), 'switched on: share card still hides private names');
  // Download a page from the share corner while names are shown: the image is rebuilt from the masked model.
  for (let i = 0; i < 4; i++) { await page.keyboard.press('ArrowRight'); await page.waitForTimeout(150); }
  const id = await page.evaluate(() => document.querySelector('#story').dataset.page);
  const sec = page.locator(`#pager > section[data-page="${id}"]`);
  await sec.locator('.rw-sharectl > button').click();
  const html = await page.evaluate(() => { let seen = ''; const mo = new MutationObserver(() => { const c = document.getElementById('rw-capture'); if (c && c.innerHTML) seen += c.innerHTML; }); mo.observe(document.body, { childList: true, subtree: true }); window.__cap = () => { mo.disconnect(); return seen; }; return true; });
  const [dl] = await Promise.all([page.waitForEvent('download'), sec.locator('[data-menu=download]').click()]);
  ok(dl.suggestedFilename() === `git-rewind-2026-octo-demo-${id}.png`, `share corner downloads the page (${dl.suggestedFilename()})`);
  const captured = await page.evaluate(() => window.__cap());
  ok(captured.length > 0 && !/billing-core|acme-inc|secret-side-project/.test(captured) && captured.includes('rw-capfoot'), 'page download is masked and carries the logo footer');
  ok(page.errors.length === 0, 'no page errors with private names shown ' + page.errors.join(' | '));
}

// 3. Errors and fallbacks.
{
  const page = await newPage();
  await mockGitHub(page);
  await page.goto(BASE + '/?u=nobody-here');
  await page.waitForSelector('#error:not([hidden])');
  ok((await page.textContent('#error-msg')).includes('could not find'), 'unknown user shows a friendly error');
  const p2 = await newPage();
  await mockGitHub(p2, { status: 403 });
  await p2.goto(BASE + '/?u=' + demo.DEMO_LOGIN);
  await p2.waitForSelector('#error:not([hidden])');
  ok((await p2.textContent('#error-msg')).includes('limit'), 'rate limit explains itself');
  ok(await p2.isVisible('#error-token'), 'rate limit offers the token path');
  const p3 = await newPage();
  await mockGitHub(p3);
  await p3.route('https://github-contributions-api.jogruber.de/**', (route) => route.abort());
  await p3.goto(BASE + '/?u=' + demo.DEMO_LOGIN);
  await p3.waitForFunction(() => window.__rewind, null, { timeout: 15000 });
  const m3 = await p3.evaluate(() => window.__rewind.model);
  ok(m3.calendarBasis.includes('90 days') && m3.totals.contributions == null && m3.totals.contributionsEstimate > 0, 'calendar outage falls back to events and labels the estimate');
}

// 4. The counter, only when a Worker with a D1 database is running too (see README):
//    node tests/smoke.mjs http://localhost:8765 http://localhost:8789
const WORKER = process.argv[3];
if (WORKER) {
  const stats = async () => (await (await fetch(WORKER + '/api/stats')).json());
  const before = await stats();
  // A normal browser user agent: the counter ignores headless browsers and bots.
  const page = await newPage({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36' });
  await mockGitHub(page);
  await page.goto(`${WORKER}/u/${demo.DEMO_LOGIN}`);
  await page.waitForFunction(() => window.__rewind, null, { timeout: 15000 });
  await page.goto(`${WORKER}/u/${demo.DEMO_LOGIN}/dna`); // a repeat visit counts too
  await page.goto(`${WORKER}/`);
  await page.goto(`${WORKER}/`);
  await page.waitForTimeout(500);
  const after = await stats();
  ok(after.links === before.links + 2, `every /u/ hit counts, repeats included (${before.links} to ${after.links})`);
  ok(after.home === before.home + 2, `every landing hit counts, repeats included (${before.home} to ${after.home})`);
  ok(after.visits === after.home + after.links, 'visits is the sum');
  ok(!JSON.stringify(after).includes(demo.DEMO_LOGIN), 'stats never include usernames');
  const bot = await fetch(`${WORKER}/u/someone`, { headers: { 'user-agent': 'Twitterbot/1.0' } });
  ok(bot.ok && (await stats()).links === after.links, 'preview crawlers are not counted');
  await page.waitForSelector('#rw-count:not([hidden])', { timeout: 5000 }).catch(() => {});
  ok(/[\d,]+\s*visits? and counting/.test(await page.evaluate(() => document.querySelector('#rw-count').innerText)), 'landing shows the visit count');
  await page.screenshot({ path: '/tmp/rw-count.png' });
}

await browser.close();
console.log(failures ? `\n${failures} check(s) failed` : '\nall checks passed');
process.exit(failures ? 1 : 0);
