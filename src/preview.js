// What a shared page link shows as its preview image (og:image). Pure: it takes the public model and a page id and
// returns the words for that page's card. The Worker draws them (worker/og.js); nothing here touches the DOM.
import { BRAND } from './config.js';
import { fmt, pct, MONTHS, hourLabel, plural } from './util.js';
import { yearGraph } from './graph.js';

// Each theme's key colour and its glow ramp, from assets/w26/tokens.css and the gold theme in assets/app.css.
export const THEMES = {
  lilac: { key: '#968ef1', glow: ['#2b234b', '#5138c7', '#6a82df', '#bdefe8'] },
  coral: { key: '#eb7d81', glow: ['#4f262a', '#a03936', '#b76038', '#3ad457'] },
  lime: { key: '#c9f56c', glow: ['#2c4423', '#4e792a', '#856a3d', '#c34d5f'] },
  gold: { key: '#f4cf63', glow: ['#3d2f12', '#9a6814', '#d89a30', '#f0a76a'] },
};

// The pages a public story can have, in story order. Anything else falls back to the opening.
export const PUBLIC_PAGES = ['opening', 'identity', 'moves', 'dna', 'hits', 'osaura', 'calendar', 'twist', 'hours',
  'community', 'personality', 'timeline', 'wild', 'aura', 'share'];

export function previewFor(m, pageId) {
  const d = m.derived || {};
  const t = m.totals || {};
  const y = m.year;
  const card = (theme, eyebrow, value, title, sub = '') => ({ theme, eyebrow, value: String(value ?? ''), title, sub });
  const contribs = t.contributions ?? d.total;
  switch (pageId) {
    case 'identity': {
      const since = m.user.createdAt ? new Date(m.user.createdAt).getUTCFullYear() : null;
      return since ? card('lilac', 'On GitHub since', since, `${plural(y - since, 'year')} of shipping`)
        : previewFor(m, 'opening');
    }
    case 'moves':
      return card('lilac', `Your ${y} in moves`, fmt(contribs), 'contributions', d.activeDays ? `across ${plural(d.activeDays, 'day')}` : '');
    case 'dna': {
      const l = m.languages?.[0];
      return l ? card('coral', 'Your programming DNA', l.name, `${pct(l.share)} of the year`,
        m.languages.slice(1, 4).map((x) => x.name).join(' · ')) : previewFor(m, 'opening');
    }
    case 'hits': {
      const r = m.topRepos?.[0];
      return r ? card('gold', 'Your greatest hits', r.name, r.stars ? `${fmt(r.stars)} stars` : (r.language || 'Top repo'),
        m.topRepos.slice(1, 4).map((x) => x.name).join(' · ')) : previewFor(m, 'opening');
    }
    case 'osaura':
      return m.stars?.total ? card('gold', 'Your open source aura', fmt(m.stars.total), 'stars collected',
        m.stars.forks ? `${fmt(m.stars.forks)} forks` : '') : previewFor(m, 'opening');
    case 'calendar':
      return d.longestStreak ? card('lime', 'Your longest streak', plural(d.longestStreak, 'day'), 'in a row',
        d.activeDays ? `${fmt(d.activeDays)} active days in ${y}` : '') : previewFor(m, 'opening');
    case 'twist':
      return d.bestMonth != null && d.bestMonthCount ? card('lime', 'Your plot twist', MONTHS[d.bestMonth], 'was your biggest month',
        `${fmt(d.bestMonthCount)} contributions`) : previewFor(m, 'opening');
    case 'hours':
      return m.hours?.peakHour != null ? card('lilac', 'Your coding hours', hourLabel(m.hours.peakHour), 'is your hour',
        m.hours.nightShare != null ? `${pct(m.hours.nightShare)} of pushes after dark` : '') : previewFor(m, 'opening');
    case 'community':
      return card('lime', 'Your community', fmt(m.user.followers ?? 0), 'followers', t.prsExternal ? `${plural(t.prsExternal, 'pull request')} to other people's repos` : '');
    case 'share': {
      // The whole summary card: languages, repos, the year's graph, contributions, streak and dev type.
      const type = m.archetype ? m.archetype.name.replace(/^The /, '') : '';
      return {
        ...card(m.archetype?.theme || m.theme || 'lilac', `This was my ${y} in code`, type, `${fmt(contribs)} contributions`),
        kind: 'summary',
        langs: (m.languages || []).slice(0, 3).map((l) => l.name),
        repos: (m.topRepos || []).slice(0, 3).map((r) => r.name),
        contributions: fmt(contribs),
        streak: d.longestStreak ? plural(d.longestStreak, 'day') : '–',
        weeks: yearGraph(m),
        graphLabel: `${y} in contributions`,
      };
    }
    case 'personality':
      return m.archetype ? card(m.archetype.theme || 'lilac', `${y} developer type`, m.archetype.name.replace(/^The /, ''),
        m.archetype.tagline || '', (m.archetype.stats || []).map(([k, v]) => `${k} ${v}`).join(' · ')) : previewFor(m, 'opening');
    case 'timeline':
      return m.createdThisYear?.length ? card('lilac', `Born in ${y}`, fmt(m.createdThisYear.length), m.createdThisYear.length === 1 ? 'new repo' : 'new repos',
        m.createdThisYear.slice(0, 3).map((r) => r.name).join(' · ')) : previewFor(m, 'opening');
    case 'wild':
      return d.bestDay?.count ? card('lilac', 'Your wildest day', fmt(d.bestDay.count), 'contributions in one day',
        new Date(d.bestDay.date + 'T00:00:00Z').toLocaleDateString('en-US', { month: 'long', day: 'numeric', timeZone: 'UTC' })) : previewFor(m, 'opening');
    case 'aura':
      return m.aura?.sentence ? card('lilac', `Your ${y} aura`, '', m.aura.sentence) : previewFor(m, 'opening');
    default:
      return card('lilac', `Your ${y} in code`, fmt(contribs), 'contributions', m.user.name ? `${m.user.name}'s year in code` : 'A year in code');
  }
}

// The words for a page link's title and description (and the alt text of its image).
export function metaFor(m, pageId) {
  const p = previewFor(m, pageId);
  const who = `@${m.user.login}`;
  const line = [p.value, p.title].filter(Boolean).join(' ');
  return {
    title: `${who}'s ${BRAND} ${m.year}: ${p.eyebrow}`,
    description: `${p.eyebrow}: ${line}.${p.sub ? ` ${p.sub}.` : ''} Rewind your own year in code.`,
    alt: `${p.eyebrow}: ${line}`,
  };
}
