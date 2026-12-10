// Public mode: unauthenticated REST only. About 10 to 14 requests, inside the 60 per hour limit.
import { API, CALENDAR_API, yearRange } from '../config.js';
import { ApiError } from '../util.js';

// The browser never sets this. The link-preview Worker may, with its own server token, to get past the shared
// 60-an-hour limit; it only ever reads public data.
let serverToken = null;
export function useServerToken(token) { serverToken = token || null; }

async function rest(path, { optional = false } = {}) {
  let res;
  try {
    const headers = { Accept: 'application/vnd.github+json' };
    if (typeof document === 'undefined') headers['User-Agent'] = 'git-rewind-preview'; // GitHub requires one from servers
    if (serverToken) headers.Authorization = `Bearer ${serverToken}`;
    res = await fetch(API + path, { headers });
  } catch (e) {
    if (optional) return null;
    throw new ApiError('We could not reach GitHub. Check your connection and try again.', { kind: 'network' });
  }
  if (res.status === 404) {
    if (optional) return null;
    throw new ApiError('We could not find that GitHub user.', { status: 404, kind: 'notfound' });
  }
  if (res.status === 403 || res.status === 429) {
    if (optional) return null;
    const reset = +res.headers.get('x-ratelimit-reset');
    const mins = reset ? Math.max(1, Math.ceil((reset * 1000 - Date.now()) / 60000)) : null;
    throw new ApiError(`GitHub's public limit is used up for your network${mins ? ` for about ${mins} minutes` : ''}. Connect with a token to skip the wait.`, { status: res.status, kind: 'ratelimit' });
  }
  if (!res.ok) {
    if (optional) return null;
    throw new ApiError(`GitHub answered ${res.status}.`, { status: res.status });
  }
  return res.json();
}

async function searchCount(q) {
  const r = await rest(`/search/issues?per_page=1&q=${encodeURIComponent(q)}`, { optional: true });
  return r ? r.total_count : null;
}

async function calendar(login, year) {
  try {
    const res = await fetch(CALENDAR_API(login, year));
    if (!res.ok) return null;
    const j = await res.json();
    if (!Array.isArray(j.contributions)) return null;
    return j.contributions.map((d) => ({ date: d.date, count: d.count }));
  } catch (e) {
    return null;
  }
}

export async function fetchPublic(login, { year, onStep = () => {} } = {}) {
  const range = yearRange(year);
  const span = `${range.from.toISOString().slice(0, 10)}..${range.to.toISOString().slice(0, 10)}`;
  const y = range.from.getUTCFullYear();
  const prevSpan = `${y - 1}-01-01..${y - 1}-12-31`;
  onStep('Finding you');
  const user = await rest(`/users/${encodeURIComponent(login)}`);
  if (user.type === 'Organization') throw new ApiError('That is an organization. Try a personal username.', { kind: 'org' });
  const u = user.login;

  onStep('Reading your repositories');
  const repos = [];
  for (let page = 1; page <= 3; page++) {
    const batch = await rest(`/users/${u}/repos?type=owner&sort=pushed&per_page=100&page=${page}`, { optional: page > 1 });
    if (!batch || !batch.length) break;
    repos.push(...batch);
    if (batch.length < 100) break;
  }

  onStep('Counting pull requests and issues');
  const [prs, prsMerged, prsExternal, issues, prsPrev] = await Promise.all([
    searchCount(`author:${u} type:pr created:${span}`),
    searchCount(`author:${u} type:pr is:merged created:${span}`),
    searchCount(`author:${u} type:pr -user:${u} created:${span}`),
    searchCount(`author:${u} type:issue created:${span}`),
    searchCount(`author:${u} type:pr created:${prevSpan}`),
  ]);

  onStep('Drawing your calendar');
  const [cal, prevCal, events] = await Promise.all([
    calendar(u, y),
    calendar(u, y - 1),
    (async () => {
      const out = [];
      for (let page = 1; page <= 3; page++) {
        const batch = await rest(`/users/${u}/events/public?per_page=100&page=${page}`, { optional: true });
        if (!batch || !batch.length) break;
        out.push(...batch);
        if (batch.length < 100) break;
      }
      return out;
    })(),
  ]);

  return { mode: 'public', range, user, repos, search: { prs, prsMerged, prsExternal, issues, prsPrev }, calendar: cal, prevCalendar: prevCal, events };
}
