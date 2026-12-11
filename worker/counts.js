// All-time visit counts in D1: every hit on the landing (/) and on story links (/u/...), repeat visits included.
// Crawlers, link-preview fetchers and headless browsers don't count. Nothing about the visitor is stored.
// If no D1 database is bound (env.DB), or its table is missing, counting is off and /api/stats answers
// { enabled: false }. Nothing here can take a page down.

const BOTS = /bot|crawl|spider|slurp|facebookexternalhit|facebot|embedly|preview|whatsapp|telegram|discord|slack|skype|linkedin|pinterest|vkshare|quora|bingpreview|headless|lighthouse|curl|wget|python|httpclient|axios|node-fetch|go-http|java\//i;
const isBot = (req) => { const ua = req.headers.get('user-agent') || ''; return !ua || BOTS.test(ua); };

// kind: 'home' (/) or 'link' (/u/...).
export async function countView(env, req, kind) {
  if (!env.DB || req.method !== 'GET' || isBot(req)) return;
  try {
    await env.DB.prepare('UPDATE counters SET value = value + 1 WHERE name = ?').bind(`${kind}_views`).run();
  } catch (e) {
    console.error('count failed: is the D1 migration applied? (npx wrangler d1 migrations apply git-rewind --remote)', e && e.message);
  }
}

// Public totals only. Cached at the edge for a minute.
const json = (body, maxAge) => new Response(JSON.stringify(body), {
  headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': `public, max-age=${maxAge}` },
});

export async function stats(env) {
  if (!env.DB) return json({ enabled: false, reason: 'no D1 database bound as DB' }, 60);
  let results;
  try {
    ({ results } = await env.DB.prepare('SELECT name, value FROM counters').all());
  } catch (e) {
    console.error('stats failed: is the D1 migration applied? (npx wrangler d1 migrations apply git-rewind --remote)', e && e.message);
    return json({ enabled: false, reason: 'counter table not ready' }, 30);
  }
  const by = Object.fromEntries(results.map((r) => [r.name, r.value]));
  const home = by.home_views || 0, links = by.link_views || 0;
  return json({ enabled: true, visits: home + links, home, links }, 60);
}
