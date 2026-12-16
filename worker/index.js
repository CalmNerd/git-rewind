// Git Rewind on Cloudflare Workers. The site itself is static (served from the repo as Workers static assets);
// this Worker only adds what a static host can't:
//   /u/<login>[/<page>]   the story, with link-preview tags for that person and page (people still get the story)
//   /og/<login>/<page>.png the preview image for that link, drawn from public GitHub data and cached for a day
//   /, /index.html        the landing, with absolute canonical, Open Graph and structured-data URLs
//   /sitemap.xml, /robots.txt
//   /api/stats            all-time visit counts of / and /u/ in D1 (worker/counts.js), when a database is bound
// Token-mode stories never reach the server (the token stays in the browser), so their links are the site
// itself and get the generic preview in assets/og.jpg.
import { fetchPublic, useServerToken } from '../src/github/public.js';
import { fromPublic } from '../src/model.js';
import { BRAND, YEAR } from '../src/config.js';
import { previewFor, metaFor, PUBLIC_PAGES } from '../src/preview.js';
import { drawCard } from './og.js';
import { countView, stats } from './counts.js';

const DAY = 86400;
const LOGIN = /^[a-z\d](?:[a-z\d]|-(?=[a-z\d])){0,38}$/i;
const DESCRIPTION = 'A year of commits, chaos and creation. Enter a GitHub username and rewind your 2026 in code, one screen at a time.';

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const origin = (env.SITE_URL || url.origin).replace(/\/$/, '');
    const path = url.pathname;
    // Every route is awaited inside the try, so a failure anywhere falls back to the static site instead of a
    // Cloudflare 1101 error page.
    try {
      if (path === '/' || path === '/index.html') {
        if (!url.search) ctx.waitUntil(countView(env, request, 'home').catch((e) => console.error('count', e)));
        return await landing(request, env, origin);
      }
      if (path === '/robots.txt') return text(`User-agent: *\nAllow: /\nDisallow: /api/\n\nSitemap: ${origin}/sitemap.xml\n`, 'text/plain');
      if (path === '/sitemap.xml') return text(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url><loc>${origin}/</loc><changefreq>weekly</changefreq><priority>1.0</priority></url>\n</urlset>\n`, 'application/xml');
      if (path === '/api/stats') return await stats(env);
      let m = path.match(/^\/u\/([^/]+)(?:\/([a-z]+))?\/?$/);
      if (m) return await story(request, env, ctx, origin, m[1], m[2]);
      m = path.match(/^\/og\/([^/]+)\/([a-z]+)\.png$/);
      if (m) return await image(request, env, ctx, origin, m[1], m[2]);
    } catch (e) {
      console.error('route failed', path, e && e.stack || e);
    }
    return env.ASSETS.fetch(request);
  },
};

const text = (body, type) => new Response(body, { headers: { 'content-type': `${type}; charset=utf-8`, 'cache-control': `public, max-age=${DAY}` } });

// ---------- HTML: the same index.html, with the right tags for the page ----------
async function indexHtml(request, env) {
  // Conditional headers are dropped: a 304 here would be rewritten into an empty page without its preview tags.
  const headers = new Headers(request.headers);
  for (const h of ['if-none-match', 'if-modified-since', 'if-match', 'if-unmodified-since', 'if-range', 'range']) headers.delete(h);
  return env.ASSETS.fetch(new Request(new URL('/index.html', request.url), { headers }));
}

function withMeta(res, meta) {
  const set = (sel, attr, value) => [sel, { element(el) { el.setAttribute(attr, value); } }];
  const rules = [
    ['title', { element(el) { el.setInnerContent(meta.title); } }],
    set('meta[name="description"]', 'content', meta.description),
    set('link[rel="canonical"]', 'href', meta.url),
    set('meta[property="og:title"]', 'content', meta.title),
    set('meta[property="og:description"]', 'content', meta.description),
    set('meta[property="og:url"]', 'content', meta.url),
    set('meta[property="og:image"]', 'content', meta.image),
    set('meta[property="og:image:alt"]', 'content', meta.alt),
    set('meta[name="twitter:title"]', 'content', meta.title),
    set('meta[name="twitter:description"]', 'content', meta.description),
    set('meta[name="twitter:image"]', 'content', meta.image),
    set('meta[name="twitter:image:alt"]', 'content', meta.alt),
    ['script#ld', { element(el) { el.setInnerContent(JSON.stringify(meta.ld), { html: false }); } }],
  ];
  // Tells the app that /u/<login>/<page> links work here, so it copies those instead of ?u= links.
  rules.push(['head', { element(el) { el.append(`<meta name="rw-links" content="path">${meta.noindex ? '<meta name="robots" content="noindex, follow">' : ''}`, { html: true }); } }]);
  const rw = new HTMLRewriter();
  for (const [sel, h] of rules) rw.on(sel, h);
  const out = rw.transform(res);
  const headers = new Headers(out.headers);
  headers.set('cache-control', 'public, max-age=300');
  return new Response(out.body, { status: 200, headers });
}

function siteLd(origin) {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebApplication',
    name: `${BRAND} ${YEAR}`,
    url: `${origin}/`,
    description: DESCRIPTION,
    applicationCategory: 'DeveloperApplication',
    operatingSystem: 'Any',
    browserRequirements: 'Requires JavaScript',
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
    image: `${origin}/assets/og.jpg`,
    author: { '@type': 'Person', name: 'CalmNrd', url: 'https://x.com/CalmNrd' },
    isAccessibleForFree: true,
  };
}

async function landing(request, env, origin) {
  const title = `${BRAND} ${YEAR}: your year in code`;
  return withMeta(await indexHtml(request, env), {
    title, description: DESCRIPTION, url: `${origin}/`, image: `${origin}/assets/og.jpg`,
    alt: `${BRAND} ${YEAR}: your code had a year. Let's rewind it.`, ld: siteLd(origin),
  });
}

async function story(request, env, ctx, origin, login, page = 'opening') {
  if (!LOGIN.test(login)) return env.ASSETS.fetch(request);
  ctx.waitUntil(countView(env, request, 'link').catch((e) => console.error('count', e)));
  if (!PUBLIC_PAGES.includes(page)) page = 'opening';
  const pagePath = page === 'opening' ? '' : `/${page}`;
  const url = `${origin}/u/${login}${pagePath}`;
  // The tags carry the page's own words when the data is at hand (cached); otherwise a plain title.
  let meta = { title: `@${login}'s ${BRAND} ${YEAR}`, description: `@${login}'s year in code, one screen at a time. Rewind your own.`, alt: `@${login}'s ${BRAND} ${YEAR}` };
  try {
    const m = await model(env, login);
    if (m) meta = metaFor(m, page);
  } catch (e) { /* the image route handles errors; the tags fall back to the plain title */ }
  // A link-preview crawler asks for the image right after this page. Start drawing it now, so it is ready (or
  // already cached) by then instead of the crawler timing out on a first, slow render.
  ctx.waitUntil(previewImage(request, env, origin, login, page).catch((e) => console.error('warm', e && e.stack || e)));
  return withMeta(await indexHtml(request, env), {
    ...meta, url, image: `${origin}/og/${login.toLowerCase()}/${page}.png`, noindex: true, ld: siteLd(origin),
  });
}

// ---------- data: public GitHub data per person, cached for a day ----------
async function model(env, login) {
  const key = new Request(`https://cache.git-rewind/data/${login.toLowerCase()}/${YEAR}`);
  const cache = caches.default;
  const hit = await cache.match(key);
  let raw;
  if (hit) raw = await hit.json();
  else {
    useServerToken(env.GITHUB_TOKEN);
    raw = await fetchPublic(login);
    await cache.put(key, new Response(JSON.stringify(raw), { headers: { 'content-type': 'application/json', 'cache-control': `public, max-age=${DAY}` } }));
  }
  // The range comes back from JSON as strings.
  raw.range = { from: new Date(raw.range.from), to: new Date(raw.range.to) };
  return fromPublic(raw);
}

// ---------- the preview image ----------
async function image(request, env, ctx, origin, login, page) {
  const generic = () => env.ASSETS.fetch(new Request(new URL('/assets/og.jpg', request.url)));
  if (!LOGIN.test(login) || !PUBLIC_PAGES.includes(page)) return generic();
  const res = await previewImage(request, env, origin, login, page);
  return res || generic();
}

// Draws (or finds stored) one person's preview image for a page. Each image is drawn once and kept in KV
// (PREVIEWS) for a few days, so link-preview crawlers almost always get a stored file: no drawing, no CPU spike,
// nothing missed. The edge cache sits in front of KV. A render already under way in this isolate is shared,
// so the page's warm-up and the crawler's request draw it once. Returns null on failure.
const KEEP = 3 * DAY; // seconds a stored preview is served before it is drawn again with fresh data
const drawing = new Map();
const pngResponse = (png) => new Response(png, { headers: {
  'content-type': 'image/png', 'content-length': String(png.byteLength),
  'cache-control': `public, max-age=${DAY}, stale-while-revalidate=${7 * DAY}`,
} });
async function previewImage(request, env, origin, login, page) {
  if (!LOGIN.test(login) || !PUBLIC_PAGES.includes(page)) return null;
  const cache = caches.default;
  const id = `/og/${login.toLowerCase()}/${page}.png`;
  const key = new Request(new URL(id, origin));
  const hit = await cache.match(key);
  if (hit) return hit;
  const kvKey = `og:${YEAR}:${login.toLowerCase()}:${page}`;
  if (env.PREVIEWS) {
    try {
      const stored = await env.PREVIEWS.get(kvKey, 'arrayBuffer');
      if (stored) { await cache.put(key, pngResponse(stored)); return pngResponse(stored); }
    } catch (e) { console.error('kv read failed', e && e.stack || e); }
  }
  if (!drawing.has(id)) {
    drawing.set(id, (async () => {
      try {
        const m = await model(env, login);
        const markSvg = await (await env.ASSETS.fetch(new Request(new URL('/assets/mark-static.svg', request.url)))).text();
        const res = await drawCard({
          card: previewFor(m, page),
          login: m.user.login,
          name: m.user.name,
          avatar: m.user.avatar ? `${m.user.avatar}${m.user.avatar.includes('?') ? '&' : '?'}s=144` : null,
          site: (env.SITE_NAME || new URL(origin).host),
          markUrl: `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(markSvg)))}`,
        });
        // The image is drawn as the body is read, so read it here, where a failure still falls back.
        const png = await res.arrayBuffer();
        await cache.put(key, pngResponse(png));
        if (env.PREVIEWS) {
          try { await env.PREVIEWS.put(kvKey, png, { expirationTtl: KEEP }); }
          catch (e) { console.error('kv write failed', e && e.stack || e); }
        }
        return png;
      } catch (e) {
        console.error('og draw failed', login, page, e && e.stack || e);
        return null;
      } finally {
        drawing.delete(id);
      }
    })());
  }
  const png = await drawing.get(id);
  return png && pngResponse(png);
}
