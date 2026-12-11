// All-time visit counts in D1: hits on the landing (/) and on story links (/u/...). Nothing else.
// A viewer counts once per day per page; crawlers, link-preview fetchers and headless browsers don't count.
// No usernames or IPs are stored, only salted hashes used to dedupe. If no D1 database is bound (env.DB),
// counting is off and /api/stats answers 404, so the site works without it.

const BOTS = /bot|crawl|spider|slurp|facebookexternalhit|facebot|embedly|preview|whatsapp|telegram|discord|slack|skype|linkedin|pinterest|vkshare|quora|bingpreview|headless|lighthouse|curl|wget|python|httpclient|axios|node-fetch|go-http|java\//i;
const isBot = (req) => { const ua = req.headers.get('user-agent') || ''; return !ua || BOTS.test(ua); };
const today = () => new Date().toISOString().slice(0, 10);

async function hash(text, salt) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${salt}:${text}`));
  return [...new Uint8Array(buf)].slice(0, 16).map((b) => b.toString(16).padStart(2, '0')).join('');
}

// kind: 'home' or 'link'; page: what was viewed ('/' or the login), so one viewer opening two links counts twice.
export async function countView(env, req, kind, page) {
  if (!env.DB || req.method !== 'GET' || isBot(req)) return;
  const ip = req.headers.get('cf-connecting-ip') || '';
  const id = await hash(`${ip}|${page.toLowerCase()}`, env.COUNT_SALT || 'git-rewind');
  const day = today();
  const r = await env.DB.prepare('INSERT OR IGNORE INTO seen_today (day, kind, id) VALUES (?, ?, ?)').bind(day, kind, id).run();
  if (!r.meta.changes) return; // already counted today
  await env.DB.batch([
    env.DB.prepare('UPDATE counters SET value = value + 1 WHERE name = ?').bind(`${kind}_views`),
    env.DB.prepare("DELETE FROM seen_today WHERE day < date('now', '-1 day')"),
  ]);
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
