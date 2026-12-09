// The one-line identity at the end: "A TypeScript-powered, late-night, multi-project builder."
export function composeAura(m) {
  const parts = [];
  const lang = m.languages[0];
  if (lang) parts.push(lang.share >= 0.4 ? `${lang.name}-powered` : `${lang.name}-leaning`);
  if (m.hours && m.hours.samples >= 20) {
    const h = m.hours.peakHour;
    parts.push(m.hours.nightShare >= 0.3 ? 'late-night' : h < 11 ? 'early-morning' : h < 17 ? 'daylight' : 'after-hours');
  } else if (m.derived && m.derived.total >= 50 && m.derived.weekendShare >= 0.3) parts.push('weekend');
  if (m.derived && m.derived.longestStreak >= 14) parts.push('streak-keeping');
  const repos = (m.topRepos || []).length;
  const n = m.mode === 'connected' ? (m.collab ? m.collab.contributedTo : 0) + repos : m.createdThisYear.length;
  parts.push(n >= 5 ? 'multi-project' : 'deep-focus');
  const noun = m.collab && m.collab.reviewed >= 40 ? 'reviewer'
    : (m.totals.prsExternal || 0) >= 10 || (m.stars && m.stars.total >= 500) ? 'open-source builder'
    : m.totals.reposCreated >= 8 ? 'starter of things' : 'builder';
  const words = parts.slice(0, 2);
  const article = /^[aeiou]/i.test(words[0] || noun) ? 'An' : 'A';
  return { sentence: `${article} ${words.join(', ')}${words.length ? ' ' : ''}${noun}.`, words, noun };
}
