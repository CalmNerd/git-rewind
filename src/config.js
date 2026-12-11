// One place for the name, the year and the endpoints.
export const BRAND = 'Git Rewind';
export const YEAR = 2026;
export const API = 'https://api.github.com';
// GitHub's own profile graph cannot be read cross-origin, so public mode reads the same daily counts from this
// open-source mirror of it (github.com/grubersjoe/github-contributions-api). Missing or blocked: we fall back.
export const CALENDAR_API = (login, year) => `https://github-contributions-api.jogruber.de/v4/${encodeURIComponent(login)}?y=${year}`;

export function yearRange(year = YEAR, now = new Date()) {
  const from = new Date(Date.UTC(year, 0, 1));
  const end = new Date(Date.UTC(year, 11, 31, 23, 59, 59));
  const to = now < end ? now : end;
  const running = now < end;
  const fmt = (d) => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
  return { from, to, running, label: running ? `Jan 1 to ${fmt(to)}` : `All of ${year}` };
}

// The name printed on the right of every downloaded image. Set SITE_NAME to the real domain once there is one;
// until then the host the page is served from is used, or the brand on localhost.
export const SITE_NAME = 'GitRewind.mohitsingh.cloud';
export function siteName() {
  if (SITE_NAME) return SITE_NAME;
  const h = location.host;
  return h && !/^(localhost|127\.|0\.0\.0\.0|\[::1\])/.test(h) ? h : BRAND;
}

// The site name in two parts for display: the name proper, then the rest of the host, set smaller and muted.
// "GitRewind.mohitsingh.cloud" gives ["GitRewind", ".mohitsingh.cloud"]; a name with no dot gives [name, ""].
export function siteParts(name = siteName()) {
  const i = name.indexOf('.');
  return i > 0 ? [name.slice(0, i), name.slice(i)] : [name, ''];
}
