// All-time visit counts in D1: every hit on the landing (/) and on story links (/u/...), repeat visits included.
// Crawlers, link-preview fetchers and headless browsers don't count. Nothing about the visitor is stored.
// If no D1 database is bound (env.DB), counting is off and /api/stats answers 404, so the site works without it.

const BOTS = /bot|crawl|spider|slurp|facebookexternalhit|facebot|embedly|preview|whatsapp|telegram|discord|slack|skype|linkedin|pinterest|vkshare|quora|bingpreview|headless|lighthouse|curl|wget|python|httpclient|axios|node-fetch|go-http|java\//i;
const isBot = (req) => { const ua = req.headers.get('user-agent') || ''; return !ua || BOTS.test(ua); };

// kind: 'home' (/) or 'link' (/u/...).
export async function countView(env, req, kind) {
  if (!env.DB || req.method !== 'GET' || isBot(req)) return;
  await env.DB.prepare('UPDATE counters SET value = value + 1 WHERE name = ?').bind(`${kind}_views`).run();
}

// Public totals only. Cached at the edge for a minute.
export async function stats(env) {
  if (!env.DB) return new Response(null, { status: 404 });
  const { results } = await env.DB.prepare('SELECT name, value FROM counters').all();
  const by = Object.fromEntries(results.map((r) => [r.name, r.value]));
  const home = by.home_views || 0, links = by.link_views || 0;
  return new Response(JSON.stringify({ visits: home + links, home, links }), {
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'public, max-age=60' },
  });
}
