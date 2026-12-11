// All-time counters in D1: link views of /u/ pages, finished stories, and unique developers.
// Usernames are never stored or returned: only a salted hash, used to dedupe. If no D1 database is bound (env.DB),
// everything here is a no-op and /api/stats answers 404, so the site works without it.

const BOTS = /bot|crawl|spider|slurp|facebookexternalhit|facebot|embedly|preview|whatsapp|telegram|discord|slack|skype|linkedin|pinterest|vkshare|quora|redditbot|bingpreview|headless|lighthouse|curl|wget|python|httpclient|axios|node-fetch|go-http|java\//i;
export const isBot = (req) => { const ua = req.headers.get('user-agent') || ''; return !ua || BOTS.test(ua); };

const today = () => new Date().toISOString().slice(0, 10);

async function hash(text, salt) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${salt}:${text}`));
  return [...new Uint8Array(buf)].slice(0, 16).map((b) => b.toString(16).padStart(2, '0')).join('');
}

// True the first time this (kind, key) is seen today, false after.
async function firstToday(db, kind, id) {
  const r = await db.prepare('INSERT OR IGNORE INTO seen_today (day, kind, id) VALUES (?, ?, ?)').bind(today(), kind, id).run();
  return r.meta.changes > 0;
}

const bump = (db, name) => db.prepare('UPDATE counters SET value = value + 1 WHERE name = ?').bind(name);

// A person opened a /u/ link. Counted once per viewer per link per day; crawlers and preview fetchers are skipped.
export async function countLinkView(env, req, login) {
  if (!env.DB || isBot(req)) return;
  const ip = req.headers.get('cf-connecting-ip') || '';
  const id = await hash(`${ip}|${login.toLowerCase()}`, env.COUNT_SALT || 'git-rewind');
  if (await firstToday(env.DB, 'view', id)) await bump(env.DB, 'link_views').run();
}

// A story reached its summary card. Counted once per developer per day; the developer is added to devs once ever.
export async function countFinished(env, req) {
  if (!env.DB) return new Response(null, { status: 404 });
  const url = new URL(req.url);
  if (req.method !== 'POST' || isBot(req)) return new Response(null, { status: 204 });
  const origin = req.headers.get('origin');
  if (origin && new URL(origin).host !== url.host) return new Response(null, { status: 403 });
  let body;
  try { body = await req.json(); } catch { return new Response(null, { status: 400 }); }
  const login = String(body?.login || '');
  if (!/^[a-z\d](?:[a-z\d]|-(?=[a-z\d])){0,38}$/i.test(login)) return new Response(null, { status: 400 });
  const id = await hash(login.toLowerCase(), env.COUNT_SALT || 'git-rewind');
  if (await firstToday(env.DB, 'story', id)) {
    await env.DB.batch([
      bump(env.DB, 'stories_finished'),
      env.DB.prepare('INSERT OR IGNORE INTO devs (id, first_seen) VALUES (?, ?)').bind(id, today()),
      // Keep the dedupe table small: drop days older than yesterday.
      env.DB.prepare("DELETE FROM seen_today WHERE day < date('now', '-1 day')"),
    ]);
  }
  return new Response(null, { status: 204 });
}

// Public totals only: no names, no per-person data. Cached at the edge for a minute.
export async function stats(env) {
  if (!env.DB) return new Response(null, { status: 404 });
  const [c, d] = await env.DB.batch([
    env.DB.prepare('SELECT name, value FROM counters'),
    env.DB.prepare('SELECT COUNT(*) AS n FROM devs'),
  ]);
  const by = Object.fromEntries(c.results.map((r) => [r.name, r.value]));
  return new Response(JSON.stringify({ devs: d.results[0].n, stories: by.stories_finished || 0, linkViews: by.link_views || 0 }), {
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'public, max-age=60' },
  });
}
