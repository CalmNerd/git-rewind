// Archetypes come from real metrics. Each rule returns a score (metric / threshold) or null when its data is
// missing. The highest score at or above 1 wins; ties go to the earlier rule. Nothing reaches 1: The Steady Builder.
import { fmt, pct, hourLabel, DAYS } from './util.js';

export const ARCHETYPES = [
  {
    id: 'night-owl', name: 'The Night Owl', theme: 'lilac', tagline: 'Your best ideas show up after everyone logs off.',
    score: (m) => (m.hours && m.hours.samples >= 20 ? m.hours.nightShare / 0.35 : null),
    stats: (m) => [['After 10PM', pct(m.hours.nightShare)], ['Peak hour', hourLabel(m.hours.peakHour)]],
  },
  {
    id: 'commit-machine', name: 'The Commit Machine', theme: 'lime', tagline: 'You treat the contribution graph like a to-do list.',
    score: (m) => {
      const d = m.derived; if (!d || m.calendarBasis.includes('90 days')) return null;
      return Math.max(d.longestStreak / 30, d.activeDays / 250, (m.totals.contributions || 0) / 1500);
    },
    stats: (m) => [['Streak', `${fmt(m.derived.longestStreak)}d`], ['Active days', fmt(m.derived.activeDays)]],
  },
  {
    id: 'open-source-hero', name: 'The Open Source Hero', theme: 'coral', tagline: 'You build things that help people you will never meet.',
    score: (m) => {
      const ext = m.mode === 'connected' ? m.totals.prsExternal : m.totals.prsExternal;
      const a = ext == null ? null : ext / 10, b = m.stars ? m.stars.total / 500 : null;
      return a == null && b == null ? null : Math.max(a || 0, b || 0);
    },
    stats: (m) => [['Ext. PRs', fmt(m.totals.prsExternal)], ['Stars', fmt(m.stars.total)]],
  },
  {
    id: 'gatekeeper', name: 'The Gatekeeper', theme: 'coral', tagline: 'Nothing ships until you say so.',
    score: (m) => (m.totals.reviews == null ? null : m.totals.reviews >= (m.totals.prs || 0) ? m.totals.reviews / 40 : 0),
    stats: (m) => [['Reviews', fmt(m.totals.reviews)], ['PRs', fmt(m.totals.prs)]],
  },
  {
    id: 'serial-builder', name: 'The Serial Builder', theme: 'lime', tagline: 'New repositories are your love language.',
    score: (m) => (m.totals.reposCreated == null ? null : m.totals.reposCreated / 8),
    stats: (m) => [['New repos', fmt(m.totals.reposCreated)], ['Top lang', m.languages[0]?.name || '–']],
  },
  {
    id: 'weekend-warrior', name: 'The Weekend Warrior', theme: 'coral', tagline: 'Your Sunday commits say everything.',
    score: (m) => (m.derived && m.derived.total >= 50 ? m.derived.weekendShare / 0.3 : null),
    stats: (m) => [['Weekends', pct(m.derived.weekendShare)], ['Best day', DAYS[m.derived.bestWeekday].slice(0, 3)]],
  },
  {
    id: 'code-wizard', name: 'The Code Wizard', theme: 'lilac', tagline: 'Five languages, zero hesitation.',
    score: (m) => (m.languages.length ? m.languages.filter((l) => l.share >= 0.05).length / 5 : null),
    stats: (m) => [['Languages', fmt(m.languages.filter((l) => l.share >= 0.05).length)], ['Top lang', m.languages[0].name]],
  },
  {
    id: 'refactoring-wizard', name: 'The Refactoring Wizard', theme: 'lilac', tagline: 'You left every codebase smaller than you found it.',
    score: (m) => (m.lines && m.lines.merged ? (m.lines.del > m.lines.add ? m.lines.merged / 15 : 0) : null),
    stats: (m) => [['Deleted', fmt(m.lines.del)], ['Added', fmt(m.lines.add)]],
  },
];

export const DEFAULT_ARCHETYPE = {
  id: 'steady-builder', name: 'The Steady Builder', theme: 'lime', tagline: 'Quiet, consistent, always shipping.',
  stats: (m) => [
    ['Active days', m.derived ? fmt(m.derived.activeDays) : '–'],
    ['Top lang', m.languages[0]?.name || '–'],
  ],
};

export function pickArchetype(m) {
  let best = null, bestScore = 1 - 1e-9;
  const scores = {};
  for (const a of ARCHETYPES) {
    let s = null;
    try { s = a.score(m); } catch (e) { s = null; }
    scores[a.id] = s;
    if (s != null && s > bestScore) { best = a; bestScore = s; }
  }
  const a = best || DEFAULT_ARCHETYPE;
  let stats = [];
  try { stats = a.stats(m); } catch (e) { stats = DEFAULT_ARCHETYPE.stats(m); }
  return { id: a.id, name: a.name, theme: a.theme, tagline: a.tagline, stats, scores, estimated: m.mode === 'public' };
}
