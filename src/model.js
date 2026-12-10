// Turns raw GitHub answers into one Rewind model for both modes. Every field may be null, which means
// "we do not know", never zero. Private repository names are masked here and nowhere else.
import { YEAR } from './config.js';
import { pickArchetype } from './archetype.js';
import { composeAura } from './aura.js';

export const PRIVATE_NAME = 'A private repo';

export function mask(repo) {
  if (!repo) return repo;
  if (repo.private) return { ...repo, name: PRIVATE_NAME, full: null, owner: null, title: null, masked: true };
  return repo;
}

const shortName = (nameWithOwner, login) => {
  const [owner, name] = String(nameWithOwner).split('/');
  return owner && owner.toLowerCase() === String(login).toLowerCase() ? name : nameWithOwner;
};

// ---------- derived numbers from a daily calendar ----------
export function deriveCalendar(cal, todayISO) {
  if (!cal || !cal.length) return null;
  const days = cal.filter((d) => d.date <= todayISO).sort((a, b) => (a.date < b.date ? -1 : 1));
  if (!days.length) return null;
  let active = 0, run = 0, longest = 0, longestEnd = null, streaks = [], total = 0, big = 0;
  const months = new Array(12).fill(0), weekdays = new Array(7).fill(0);
  let best = days[0];
  for (const d of days) {
    const dt = new Date(d.date + 'T00:00:00Z');
    months[dt.getUTCMonth()] += d.count;
    weekdays[dt.getUTCDay()] += d.count;
    total += d.count;
    if (d.count >= 10) big++;
    if (d.count > best.count) best = d;
    if (d.count > 0) { active++; run++; if (run > longest) { longest = run; longestEnd = d.date; } }
    else { if (run) streaks.push(run); run = 0; }
  }
  if (run) streaks.push(run);
  const lastMonth = new Date(days[days.length - 1].date + 'T00:00:00Z').getUTCMonth();
  const firstMonth = new Date(days[0].date + 'T00:00:00Z').getUTCMonth();
  const span = months.slice(firstMonth, lastMonth + 1);
  const bestMonth = months.indexOf(Math.max(...months));
  const monthAvg = span.length ? span.reduce((a, b) => a + b, 0) / span.length : 0;
  const bestWeekday = weekdays.indexOf(Math.max(...weekdays));
  return {
    days, total, activeDays: active, longestStreak: longest, longestStreakEnd: longestEnd,
    averageStreak: streaks.length ? streaks.reduce((a, b) => a + b, 0) / streaks.length : 0,
    months, firstMonth, lastMonth, bestMonth, bestMonthCount: months[bestMonth], monthAvg,
    weekdays, bestWeekday, weekendShare: total ? (weekdays[0] + weekdays[6]) / total : 0,
    bestDay: best.count > 0 ? best : null, bigDays: big, dayCount: days.length,
  };
}

export function deriveHours(timestamps) {
  if (!timestamps || timestamps.length < 1) return null;
  const hours = new Array(24).fill(0);
  for (const t of timestamps) { const d = new Date(t); if (!isNaN(d)) hours[d.getHours()]++; }
  const n = hours.reduce((a, b) => a + b, 0);
  if (!n) return null;
  const night = [22, 23, 0, 1, 2, 3].reduce((a, h) => a + hours[h], 0);
  const peak = hours.indexOf(Math.max(...hours));
  return { hours, samples: n, nightShare: night / n, peakHour: peak };
}

function languageShares(weights) {
  const total = Object.values(weights).reduce((a, b) => a + b, 0);
  if (!total) return [];
  return Object.entries(weights)
    .map(([name, w]) => ({ name, share: w / total }))
    .sort((a, b) => b.share - a.share);
}

const todayISO = (range) => range.to.toISOString().slice(0, 10);
const inRange = (iso, range) => { const t = new Date(iso); return t >= range.from && t <= range.to; };

// ---------- public mode ----------
export function fromPublic(raw) {
  const { range, user, repos, search, calendar, events, prevCalendar } = raw;
  const own = repos.filter((r) => !r.fork);
  const pushed = own.filter((r) => r.pushed_at && inRange(r.pushed_at, range));

  // Languages: share of the owned repos you pushed to this year, by primary language.
  let basis = `Share of the repos you pushed to in ${range.from.getUTCFullYear()}`;
  let pool = pushed.filter((r) => r.language);
  if (pool.length < 2) { pool = own.filter((r) => r.language); basis = 'Share of all your public repos'; }
  const lw = {};
  for (const r of pool) lw[r.language] = (lw[r.language] || 0) + 1;
  const languages = languageShares(lw);

  const starsTotal = own.reduce((a, r) => a + r.stargazers_count, 0);
  const forksTotal = own.reduce((a, r) => a + r.forks_count, 0);
  const byStars = [...own].sort((a, b) => b.stargazers_count - a.stargazers_count || new Date(b.pushed_at) - new Date(a.pushed_at));
  const repoOut = (r) => ({ name: r.name, private: false, stars: r.stargazers_count, forks: r.forks_count, language: r.language, created: r.created_at, pushed: r.pushed_at, description: r.description });
  const topRepos = (starsTotal > 0 ? byStars.filter((r) => r.stargazers_count > 0) : pushed).slice(0, 5).map(repoOut);

  const created = own.filter((r) => inRange(r.created_at, range))
    .sort((a, b) => new Date(b.created_at) - new Date(a.created_at)).map(repoOut);
  const oldest = [...own].sort((a, b) => new Date(a.created_at) - new Date(b.created_at))[0];

  // Calendar: the profile graph, else a 90-day sketch from public events.
  let cal = calendar, calendarBasis = 'Your public contribution graph';
  const pushTimes = [];
  const evDays = {};
  for (const e of events || []) {
    const day = e.created_at.slice(0, 10);
    let w = 1;
    if (e.type === 'PushEvent') { w = Math.max(1, e.payload?.size || e.payload?.distinct_size || 1); for (let i = 0; i < Math.min(w, 20); i++) pushTimes.push(e.created_at); }
    if (['PushEvent', 'PullRequestEvent', 'IssuesEvent', 'PullRequestReviewEvent', 'CreateEvent'].includes(e.type)) evDays[day] = (evDays[day] || 0) + w;
  }
  if (!cal || !cal.some((d) => d.count > 0)) {
    const keys = Object.keys(evDays).sort();
    if (keys.length) {
      cal = [];
      const end = new Date(todayISO(range) + 'T00:00:00Z');
      for (let i = 89; i >= 0; i--) { const d = new Date(end - i * 864e5).toISOString().slice(0, 10); if (d >= range.from.toISOString().slice(0, 10)) cal.push({ date: d, count: evDays[d] || 0 }); }
      calendarBasis = 'Your last 90 days of public activity';
    } else cal = null;
  }
  const derived = deriveCalendar(cal, todayISO(range));
  const hours = pushTimes.length >= 20 ? deriveHours(pushTimes) : null;

  const contributions = derived && calendarBasis.startsWith('Your public contribution') ? derived.total : null;
  const fallbackTotal = [search.prs, search.issues].every((x) => x == null) ? null : (search.prs || 0) + (search.issues || 0) + Object.values(evDays).reduce((a, b) => a + b, 0);

  const model = {
    mode: 'public', year: range.from.getUTCFullYear() || YEAR, rangeLabel: range.label, running: range.running,
    user: { login: user.login, name: user.name || user.login, avatar: user.avatar_url, createdAt: user.created_at, followers: user.followers, following: user.following, publicRepos: user.public_repos, bio: user.bio },
    totals: {
      contributions, contributionsEstimate: contributions == null ? fallbackTotal : null,
      commits: null, prs: search.prs, prsMerged: search.prsMerged, prsExternal: search.prsExternal, issues: search.issues,
      reviews: null, reposCreated: created.length, restricted: 0,
    },
    calendar: cal, calendarBasis, derived,
    languages, languageBasis: basis,
    topRepos, topReposBasis: starsTotal > 0 ? 'stars' : 'recent',
    stars: { total: starsTotal, forks: forksTotal, starredRepos: own.filter((r) => r.stargazers_count > 0).length, mostForked: [...own].sort((a, b) => b.forks_count - a.forks_count)[0] ? repoOut([...own].sort((a, b) => b.forks_count - a.forks_count)[0]) : null },
    hours, hoursBasis: 'From your last 90 days of public pushes',
    collab: null, wins: [],
    prev: (() => {
      const pd = contributions != null ? deriveCalendar(prevCalendar, '9999-12-31') : null;
      return pd && pd.total ? { contributions: pd.total, commits: null, prs: search.prsPrev ?? null, issues: null, activeDays: pd.activeDays, longestStreak: pd.longestStreak } : null;
    })(),
    createdThisYear: created, oldestRepo: oldest ? repoOut(oldest) : null,
  };
  return finish(model);
}

// ---------- connected mode ----------
// revealPrivate: keep the person's own private repo names, each paired with its masked form (maskName, maskTitle,
// maskDetail) so the story can switch between them. The share card and downloads are always built from
// a model made without it, so the card and the PNG never carry private names.
export function fromConnected(raw, { revealPrivate = false } = {}) {
  const { range, viewer: v, prev, commitTimes } = raw;
  const cc = v.contributionsCollection;
  const login = v.login;
  const cal = cc.contributionCalendar.weeks.flatMap((w) => w.contributionDays.map((d) => ({ date: d.date, count: d.contributionCount })));
  const derived = deriveCalendar(cal, todayISO(range));

  // Languages weighted by commits: each repo's commits spread over its languages by size.
  const lw = {};
  for (const r of cc.commitContributionsByRepository) {
    const edges = r.repository.languages?.edges || [];
    const total = edges.reduce((a, e) => a + e.size, 0);
    if (total) for (const e of edges) lw[e.node.name] = (lw[e.node.name] || 0) + r.contributions.totalCount * (e.size / total);
    else if (r.repository.primaryLanguage) lw[r.repository.primaryLanguage.name] = (lw[r.repository.primaryLanguage.name] || 0) + r.contributions.totalCount;
  }
  let languages = languageShares(lw), languageBasis = 'Weighted by your commits';
  if (!languages.length) {
    const w2 = {};
    for (const r of v.repositories.nodes) if (r.primaryLanguage) w2[r.primaryLanguage.name] = (w2[r.primaryLanguage.name] || 0) + 1;
    languages = languageShares(w2); languageBasis = 'Share of the repos you own';
  }

  // Repos by activity: commits plus PRs.
  const map = new Map();
  const touch = (repo, commits, prs) => {
    const k = repo.nameWithOwner;
    const cur = map.get(k) || { name: shortName(k, login), full: k, private: repo.isPrivate, stars: repo.stargazerCount, forks: repo.forkCount, language: repo.primaryLanguage?.name || null, owner: repo.owner?.login, commits: 0, prs: 0 };
    cur.commits += commits; cur.prs += prs; map.set(k, cur);
  };
  for (const r of cc.commitContributionsByRepository) touch(r.repository, r.contributions.totalCount, 0);
  for (const r of cc.pullRequestContributionsByRepository) touch(r.repository, 0, r.contributions.totalCount);
  const active = [...map.values()].sort((a, b) => b.commits + b.prs - (a.commits + a.prs));
  let privateN = 0;
  const topRepos = active.slice(0, 5).map((r) => {
    if (!r.private) return r;
    const masked = `${PRIVATE_NAME}${active.filter((x) => x.private).length > 1 ? ` #${++privateN}` : ''}`;
    return revealPrivate ? { ...r, maskName: masked } : { ...mask(r), name: masked };
  });

  const ownPublic = v.repositories.nodes.filter((r) => !r.isPrivate);
  const byStars = [...ownPublic].sort((a, b) => b.stargazerCount - a.stargazerCount);

  // Collaboration and wins.
  const prs = (cc.pullRequestContributions.nodes || []).map((n) => n.pullRequest).filter(Boolean);
  const merged = prs.filter((p) => p.merged);
  const external = merged.filter((p) => p.repository.owner.login.toLowerCase() !== login.toLowerCase());
  const people = new Set();
  for (const n of cc.pullRequestReviewContributions.nodes || []) {
    const a = n.pullRequest?.author?.login; if (a && a.toLowerCase() !== login.toLowerCase()) people.add(a);
  }
  const wins = [];
  const biggest = [...merged].sort((a, b) => b.additions + b.deletions - (a.additions + a.deletions))[0];
  if (biggest) {
    const lines = `+${biggest.additions.toLocaleString('en-US')} −${biggest.deletions.toLocaleString('en-US')} in `;
    const priv = biggest.repository.isPrivate;
    const masked = { title: 'A pull request in a private repo', detail: lines + PRIVATE_NAME };
    const real = { title: biggest.title, detail: lines + shortName(biggest.repository.nameWithOwner, login) };
    wins.push({ kind: 'biggest', label: 'Biggest merged PR', ...(priv && !revealPrivate ? masked : real), ...(priv && revealPrivate ? { maskTitle: masked.title, maskDetail: masked.detail } : {}) });
  }
  const starExt = [...external].filter((p) => !p.repository.isPrivate).sort((a, b) => b.repository.stargazerCount - a.repository.stargazerCount)[0];
  if (starExt) wins.push({ kind: 'oss', label: 'Most-starred project you shipped to', title: starExt.repository.nameWithOwner, detail: `${starExt.repository.stargazerCount.toLocaleString('en-US')} stars · "${starExt.title}"` });
  const newExternal = active.filter((r) => r.owner && r.owner.toLowerCase() !== login.toLowerCase());
  if (newExternal.length) {
    const firstPublic = newExternal.find((r) => !r.private);
    const firstAny = newExternal[0];
    const maskedDetail = firstPublic ? `Including ${firstPublic.full}` : 'All of them private';
    const detail = revealPrivate ? `Including ${firstAny.full}` : maskedDetail;
    wins.push({ kind: 'first', label: 'Other people’s repos you committed to', title: `${newExternal.length} ${newExternal.length === 1 ? 'repo' : 'repos'}`, detail, ...(detail !== maskedDetail ? { maskDetail: maskedDetail } : {}) });
  }
  const add = merged.reduce((a, p) => a + p.additions, 0), del = merged.reduce((a, p) => a + p.deletions, 0);

  const prevDerived = prev ? deriveCalendar(prev.contributionCalendar.weeks.flatMap((w) => w.contributionDays.map((d) => ({ date: d.date, count: d.contributionCount }))), '9999-12-31') : null;
  const created = v.repositories.nodes.filter((r) => inRange(r.createdAt, range));

  const model = {
    mode: 'connected', revealPrivate, hasPrivate: active.slice(0, 5).some((r) => r.private) || merged.some((p) => p.repository.isPrivate), year: range.from.getUTCFullYear() || YEAR, rangeLabel: range.label, running: range.running,
    user: { login, name: v.name || login, avatar: v.avatarUrl, createdAt: v.createdAt, followers: v.followers.totalCount, following: v.following.totalCount, publicRepos: ownPublic.length },
    totals: {
      contributions: cc.contributionCalendar.totalContributions, contributionsEstimate: null,
      commits: cc.totalCommitContributions, prs: cc.totalPullRequestContributions, prsMerged: merged.length,
      prsExternal: external.length, issues: cc.totalIssueContributions, reviews: cc.totalPullRequestReviewContributions,
      reposCreated: cc.totalRepositoryContributions, restricted: cc.restrictedContributionsCount,
    },
    calendar: cal, calendarBasis: 'Your contribution graph, private work included', derived,
    languages, languageBasis,
    topRepos, topReposBasis: 'activity',
    stars: { total: ownPublic.reduce((a, r) => a + r.stargazerCount, 0), forks: ownPublic.reduce((a, r) => a + r.forkCount, 0), starredRepos: ownPublic.filter((r) => r.stargazerCount > 0).length, top: byStars[0] ? { name: byStars[0].name, stars: byStars[0].stargazerCount } : null },
    hours: deriveHours(commitTimes), hoursBasis: `From ${commitTimes.length.toLocaleString('en-US')} commits on your top repos, in your time zone`,
    collab: { reviewed: cc.totalPullRequestReviewContributions, people: people.size, contributedTo: v.repositoriesContributedTo.totalCount, externalMerged: external.length, merged: merged.length },
    wins, lines: { add, del, merged: merged.length },
    prev: prev ? { contributions: prev.contributionCalendar.totalContributions, commits: prev.totalCommitContributions, prs: prev.totalPullRequestContributions, issues: prev.totalIssueContributions, activeDays: prevDerived?.activeDays ?? null, longestStreak: prevDerived?.longestStreak ?? null } : null,
    createdThisYear: created.map((r) => mask({ name: r.name, private: r.isPrivate, created: r.createdAt, language: r.primaryLanguage?.name })),
  };
  return finish(model);
}

function finish(model) {
  model.archetype = pickArchetype(model);
  model.aura = composeAura(model);
  model.theme = model.archetype.theme;
  return model;
}
