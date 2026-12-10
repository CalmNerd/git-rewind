// Deterministic demo data in the exact shape GitHub returns, for ?demo=public / ?demo=connected and for tests.
// The person and every number here are invented.
const YEAR = 2026;
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

export const DEMO_LOGIN = 'octo-demo';
export const DEMO_AVATAR = new URL('../assets/demo-avatar.svg', import.meta.url).href;

export function demoCalendar(year = YEAR, seed = 7, until = '2026-12-09') {
  const r = rng(seed), out = [];
  for (let d = new Date(Date.UTC(year, 0, 1)); d.getUTCFullYear() === year; d = new Date(+d + 864e5)) {
    const iso = d.toISOString().slice(0, 10), m = d.getUTCMonth(), wd = d.getUTCDay();
    let base = 2 + (m === 8 ? 9 : m === 9 ? 4 : 0) + (wd === 0 || wd === 6 ? -1 : 1);
    let c = r() < 0.27 ? 0 : Math.round(base * (0.3 + r() * 1.6));
    if (iso > until) c = 0;
    out.push({ date: iso, count: Math.max(0, c) });
  }
  return out;
}

const LANGS = [['TypeScript', '#3178c6'], ['Python', '#3572A5'], ['Go', '#00ADD8'], ['Rust', '#dea584'], ['Shell', '#89e051'], ['CSS', '#563d7c']];
const REPOS = [
  ['pixel-forge', 'TypeScript', 2140, 188, '2023-04-02'], ['tiny-queue', 'Go', 812, 61, '2022-01-19'], ['dotfiles', 'Shell', 96, 12, '2019-06-11'],
  ['ml-sandbox', 'Python', 54, 9, '2026-02-14'], ['rusty-cli', 'Rust', 31, 2, '2026-05-08'], ['notes-app', 'TypeScript', 12, 1, '2026-09-03'],
  ['weekend-hack', 'TypeScript', 3, 0, '2026-09-21'], ['blog', 'CSS', 2, 0, '2020-03-30'], ['scratch', null, 0, 0, '2026-11-02'],
];

export function demoPublicRaw(range) {
  const user = { login: DEMO_LOGIN, type: 'User', name: 'Octo Demo', avatar_url: DEMO_AVATAR, created_at: '2018-03-12T10:00:00Z', followers: 2412, following: 180, public_repos: REPOS.length, bio: 'Builds small tools.' };
  const repos = REPOS.map(([name, language, stars, forks, created], i) => ({
    name, full_name: `${DEMO_LOGIN}/${name}`, fork: false, language, stargazers_count: stars, forks_count: forks, created_at: created + 'T12:00:00Z',
    pushed_at: i < 7 ? `2026-${String(12 - i).padStart(2, '0')}-0${(i % 8) + 1}T12:00:00Z` : '2025-08-01T12:00:00Z', description: null, size: 1000,
  }));
  const r = rng(3), events = [];
  for (let i = 0; i < 160; i++) {
    const t = new Date(Date.UTC(2026, 11, 9) - Math.floor(r() * 85) * 864e5);
    const hour = r() < 0.45 ? 22 + Math.floor(r() * 5) : 9 + Math.floor(r() * 10);
    t.setUTCHours(hour % 24, Math.floor(r() * 60));
    events.push({ type: 'PushEvent', created_at: t.toISOString(), payload: { size: 1 + Math.floor(r() * 3) } });
  }
  return { mode: 'public', range, user, repos, search: { prs: 84, prsMerged: 71, prsExternal: 23, issues: 37, prsPrev: 51 }, calendar: demoCalendar(),
    prevCalendar: demoCalendar(2025, 5, '2025-12-31').map((d) => ({ ...d, count: Math.round(d.count * 0.7) })), events };
}

export function demoGraphQLViewer() {
  const cal = demoCalendar();
  const weeks = [];
  for (let i = 0; i < cal.length; i += 7) weeks.push({ contributionDays: cal.slice(i, i + 7).map((d) => ({ date: d.date, contributionCount: d.count })) });
  const total = cal.reduce((a, d) => a + d.count, 0);
  const repo = (name, lang, stars, priv = false, owner = DEMO_LOGIN, langs = null) => ({
    id: 'R_' + name, nameWithOwner: `${owner}/${name}`, isPrivate: priv, stargazerCount: stars, forkCount: Math.round(stars / 12), owner: { login: owner },
    primaryLanguage: lang ? { name: lang, color: '#888' } : null,
    languages: { edges: (langs || [[lang, 100]]).filter((x) => x[0]).map(([n, s]) => ({ size: s * 1000, node: { name: n, color: '#888' } })) },
  });
  const commitRepos = [
    [repo('pixel-forge', 'TypeScript', 2140, false, DEMO_LOGIN, [['TypeScript', 80], ['CSS', 15], ['Shell', 5]]), 412],
    [repo('billing-core', 'Go', 0, true, 'acme-inc', [['Go', 90], ['Shell', 10]]), 288],
    [repo('tiny-queue', 'Go', 812), 140],
    [repo('ml-sandbox', 'Python', 54), 96],
    [repo('web-platform', 'TypeScript', 48200, false, 'big-oss', [['TypeScript', 70], ['Rust', 30]]), 41],
    [repo('rusty-cli', 'Rust', 31), 37],
  ];
  const prs = [];
  const r = rng(11);
  for (let i = 0; i < 84; i++) {
    const ext = i % 4 === 0, priv = i % 7 === 1;
    prs.push({ pullRequest: { title: ext ? 'Speed up incremental builds by caching the module graph' : priv ? 'Secret billing change' : 'Refine the share card export', additions: Math.round(r() * (i === 5 ? 4000 : 400)), deletions: Math.round(r() * 300), merged: i % 6 !== 0, createdAt: '2026-06-01T00:00:00Z',
      repository: ext ? { nameWithOwner: 'big-oss/web-platform', isPrivate: false, stargazerCount: 48200, owner: { login: 'big-oss' } } : priv ? { nameWithOwner: 'acme-inc/billing-core', isPrivate: true, stargazerCount: 0, owner: { login: 'acme-inc' } } : { nameWithOwner: `${DEMO_LOGIN}/pixel-forge`, isPrivate: false, stargazerCount: 2140, owner: { login: DEMO_LOGIN } } } });
  }
  const reviews = [];
  for (let i = 0; i < 100; i++) reviews.push({ pullRequest: { author: { login: ['ana', 'li', 'sam', 'kofi', 'mira', 'jo', 'dev'][i % 7] }, repository: { isPrivate: i % 3 === 0 } } });
  return {
    id: 'U_demo', login: DEMO_LOGIN, name: 'Octo Demo', avatarUrl: DEMO_AVATAR, createdAt: '2018-03-12T10:00:00Z',
    followers: { totalCount: 2412 }, following: { totalCount: 180 },
    repositories: { totalCount: REPOS.length + 2, nodes: [...REPOS.map(([name, lang, stars, forks, created]) => ({ name, nameWithOwner: `${DEMO_LOGIN}/${name}`, isPrivate: false, stargazerCount: stars, forkCount: forks, createdAt: created + 'T12:00:00Z', primaryLanguage: lang ? { name: lang, color: '#888' } : null })),
      { name: 'secret-side-project', nameWithOwner: `${DEMO_LOGIN}/secret-side-project`, isPrivate: true, stargazerCount: 0, forkCount: 0, createdAt: '2026-07-07T00:00:00Z', primaryLanguage: { name: 'Rust', color: '#888' } }] },
    repositoriesContributedTo: { totalCount: 9 },
    contributionsCollection: {
      totalCommitContributions: Math.round(total * 0.72), totalPullRequestContributions: 84, totalIssueContributions: 37,
      totalPullRequestReviewContributions: 160, totalRepositoryContributions: 6, restrictedContributionsCount: 312,
      contributionCalendar: { totalContributions: total, weeks },
      commitContributionsByRepository: commitRepos.map(([repository, n]) => ({ contributions: { totalCount: n }, repository })),
      pullRequestContributionsByRepository: [[commitRepos[0][0], 40], [commitRepos[4][0], 21], [commitRepos[1][0], 12]].map(([repository, n]) => ({ contributions: { totalCount: n }, repository })),
      pullRequestContributions: { nodes: prs },
      pullRequestReviewContributions: { nodes: reviews },
    },
  };
}

export function demoPrev() {
  const cal = demoCalendar(2025, 5, '2025-12-31').map((d) => ({ ...d, count: Math.round(d.count * 0.7) }));
  const weeks = [];
  for (let i = 0; i < cal.length; i += 7) weeks.push({ contributionDays: cal.slice(i, i + 7).map((d) => ({ date: d.date, contributionCount: d.count })) });
  const total = cal.reduce((a, d) => a + d.count, 0);
  return { totalCommitContributions: Math.round(total * 0.7), totalPullRequestContributions: 51, totalIssueContributions: 30, restrictedContributionsCount: 120, contributionCalendar: { totalContributions: total, weeks } };
}

export function demoCommitTimes() {
  const r = rng(19), out = [];
  for (let i = 0; i < 380; i++) {
    const d = new Date(Date.UTC(2026, Math.floor(r() * 11), 1 + Math.floor(r() * 28)));
    const local = r() < 0.42 ? 22 + Math.floor(r() * 4) : 10 + Math.floor(r() * 10);
    d.setHours(local % 24, Math.floor(r() * 60));
    out.push(d.toISOString());
  }
  return out;
}

export function demoConnectedRaw(range) {
  return { mode: 'connected', range, viewer: demoGraphQLViewer(), prev: demoPrev(), commitTimes: demoCommitTimes() };
}
