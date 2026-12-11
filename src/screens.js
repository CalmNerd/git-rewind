// One builder per page. Each returns a page spec { html, now?, staged? } or a fallback page when its data is missing.
// Pages follow the study's grammar: hero rises, siblings at 100 ms, body fades at 800 ms, timer, then controls.
import { siteParts } from './config.js';
import { graphSVG } from './graph.js';
import { esc, fmt, pct, plural, MONTHS, DAYS, hourLabel, sized } from './util.js';

const R = (kind = '') => (kind ? ` data-reveal="${kind}"` : ' data-reveal');
const D = (ms) => ` data-delay="${ms}"`;
const note = (text, delay = 1200) => (text ? `<p class="rw-note" data-reveal="fade"${D(delay)}>${esc(text)}</p>` : '');

function page({ theme = 'lilac', art = '', glows = false, edge = false, timer = 3000, share = false, body, bodyCls = '', cls = '', now = null, id }) {
  const attrs = [
    `class="w26-story ${cls}"`, `data-theme="${theme}"`, 'data-w26-story', 'data-bar="none"', 'data-grain', 'data-next',
    art ? `data-art="${art}"` : '', glows ? 'data-glows' : '', timer ? `data-timer="${timer}"` : '',
    share ? 'data-share="Share this story"' : '', id ? `data-page="${id}"` : '',
  ].filter(Boolean).join(' ');
  return { html: `<section ${attrs}>${edge ? '<i class="w26-edgeglow"></i>' : ''}<div class="w26-story__body ${bodyCls}">${body}</div></section>`, now, id };
}

// A private name the person can switch on in their own story: both forms are rendered, CSS shows one.
const pn = (real, masked) => (masked == null ? esc(real) : `<span class="rw-pn"><span class="rw-pn__real">${esc(real)}</span><span class="rw-pn__mask">${esc(masked)}</span></span>`);
const privToggle = (m) => (m.revealPrivate && m.hasPrivate ? `<label class="rw-privtoggle"><input type="checkbox" data-private-toggle checked> <span>Show my private repo names</span></label>` : '');

const avatar = (m, size = 112) => `<img class="rw-avatar" src="${esc(sized(m.user.avatar, size * 2))}" alt="" width="${size}" height="${size}" crossorigin="anonymous"${R('tile')}>`;
const firstName = (m) => esc((m.user.name || m.user.login).split(/\s+/)[0]);

// ---------- shared pages ----------
export function opening(m) {
  return page({
    id: 'opening', theme: 'lilac', art: 'arcs', timer: 2600,
    body: `${avatar(m)}
      <p class="w26-eyebrow rw-handle"${R()}>@${esc(m.user.login)}</p>
      <h2 class="w26-h w26-h--lg"${R('title')}>${m.year} was not just<br>another year</h2>
      <p class="w26-body"${R('fade')}>You shipped things, ${firstName(m)}. Let’s rewind.</p>`,
  });
}


// A commit on a line: the prefix for values counted in commits and pull requests.
const COMMIT_ICON = '<svg class="rw-valicon" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M21 13c.55 0 1-.45 1-1s-.45-1-1-1h-4.1a5 5 0 0 0-9.8 0H3c-.55 0-1 .45-1 1s.45 1 1 1h4.1a5 5 0 0 0 9.8 0zm-9 2c-1.66 0-3-1.34-3-3s1.34-3 3-3s3 1.34 3 3s-1.34 3-3 3"/></svg>';

function rankRows(rows, { active = 0, hint = '', icon = '' } = {}) {
  return `<ol class="w26-ranklist rw-ranklist">${rows.map((r, i) => `
    <li class="${i === active ? 'is-active' : ''}"${R()}>
      <span class="w26-ranklist__n">${i + 1}</span>
      <span class="w26-ranklist__t">${r.html ?? esc(r.name)}</span>
      <span class="rw-val">${icon}${esc(r.value ?? '')}</span>
      ${i === active && (hint || r.hint) ? `<span class="w26-ranklist__hint">${esc(hint || r.hint)}</span>` : ''}
    </li>`).join('')}</ol>`;
}

export function dna(m, theme = 'coral') {
  const langs = m.languages.slice(0, 5);
  if (!langs.length) {
    return page({
      id: 'dna', theme, art: 'satin', timer: 2600,
      body: `<p class="w26-eyebrow"${R()}>Your programming DNA</p>
        <h2 class="w26-h"${R('title')}>Plain text,<br>pure intent</h2>
        <p class="w26-body"${R('fade')}>Your repos kept their languages to themselves. Docs, configs and ideas count too.</p>`,
    });
  }
  const top = langs[0];
  const hint = top.share >= 0.4 ? `Your relationship with ${top.name} is getting serious`
    : langs.length >= 5 ? 'A little bit of everything' : `${pct(top.share)} of the year`;
  return page({
    id: 'dna', theme, art: 'satin', timer: 3400,
    bodyCls: 'w26-story__body--top rw-listpage',
    body: `<h2 class="w26-h w26-h--sm rw-listtitle"${R('title')}>Your programming DNA</h2>
      ${rankRows(langs.map((l) => ({ name: l.name, value: pct(l.share) })), { hint })}
      ${note(m.languageBasis, 900)}`,
  });
}

export function calendarPage(m, theme = 'lime') {
  const d = m.derived;
  if (!d || !d.activeDays) {
    return page({
      id: 'calendar', theme, art: 'rings', timer: 2600,
      body: `<p class="w26-eyebrow"${R()}>Your contribution calendar</p>
        <h2 class="w26-h"${R('title')}>Some years are<br>for thinking</h2>
        <p class="w26-body"${R('fade')}>Your public graph stayed quiet this year. The best work often happens off the record.</p>`,
    });
  }
  // Two blocks of weeks so the cells stay legible in a 402 pt frame.
  const days = d.days;
  const start = new Date(days[0].date + 'T00:00:00Z').getUTCDay();
  const cells = new Array(start).fill(null).concat(days);
  const weeks = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  const max = Math.max(...days.map((x) => x.count), 1);
  const lvl = (c) => (c == null ? 'x' : c === 0 ? 0 : Math.min(4, Math.ceil((c / max) * 4)));
  const half = Math.ceil(weeks.length / 2);
  const block = (ws, offset) => `<div class="rw-heat" style="--cols:${ws.length}">${ws.map((w, wi) => w.map((c) => `<i class="l${lvl(c?.count)}" style="--w:${wi + offset}"${c ? ` title="${c.date}: ${c.count}"` : ''}></i>`).join('') + (w.length < 7 ? '<i class="lx"></i>'.repeat(7 - w.length) : '')).join('')}</div>`;
  const heat = weeks.length > 20 ? block(weeks.slice(0, half), 0) + block(weeks.slice(half), half) : block(weeks, 0);
  const big = d.bigDays >= 5 ? `<b>${d.bigDays} days</b> where you couldn’t leave the terminal.` : d.weekendShare >= 0.3 ? `<b>${pct(d.weekendShare)}</b> of it happened on weekends.` : `Your best day of the week: <b>${DAYS[d.bestWeekday]}</b>.`;
  return page({
    id: 'calendar', theme, glows: true, timer: 4200, bodyCls: 'w26-story__body--top rw-calpage',
    body: `<h2 class="w26-h w26-h--light"${R('title')}>You showed up for<br><b>${plural(d.activeDays, 'day')}</b></h2>
      <div class="rw-heatwrap"${R()}>${heat}</div>
      <dl class="w26-stats rw-stats"${R()}>
        <div><dt>Longest streak</dt><dd>${plural(d.longestStreak, 'day')}</dd></div>
        <div><dt>Best month</dt><dd>${MONTHS[d.bestMonth]}</dd></div>
        <div><dt>Best weekday</dt><dd>${DAYS[d.bestWeekday]}</dd></div>
        <div><dt>Biggest day</dt><dd>${d.bestDay ? `${fmt(d.bestDay.count)} on ${shortDate(d.bestDay.date)}` : '–'}</dd></div>
      </dl>
      <p class="w26-body"${R('fade')}${D(1500)}>${big}</p>
      ${note(m.calendarBasis, 1700)}`,
  });
}

const shortDate = (iso) => new Date(iso + 'T00:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });

export function personality(m) {
  const a = m.archetype;
  const name = a.name.replace(/^The /, '');
  const size = name.length > 16 ? 40 : name.length > 12 ? 48 : 60;
  const d = m.derived;
  const back = [
    ['Top language', m.languages[0]?.name || '–'],
    ['Active days', d ? fmt(d.activeDays) : '–'],
    ['Longest streak', d ? `${fmt(d.longestStreak)} days` : '–'],
    ['Best month', d ? MONTHS[d.bestMonth].slice(0, 3) : '–'],
  ];
  const spine = `<div class="w26-card__spine"><span class="w26-card__disc"></span><span class="w26-card__lockup">${m.year} <em>REWIND</em></span><span class="w26-card__role">DEV TYPE</span><span class="w26-card__score" data-fit="7">@${esc(m.user.login.toUpperCase())}</span></div>`;
  return page({
    id: 'personality', theme: a.theme, glows: true, edge: true, timer: 3800, bodyCls: 'rw-cardpage',
    body: `<p class="w26-eyebrow"${R()}>Your developer personality</p>
      <div class="w26-cardscene rw-cardscene" data-w26-stack${R('scale')}>
        <i class="w26-sparkle" style="left:-26px;top:150px;z-index:60"></i><i class="w26-sparkle" style="right:-30px;top:330px;z-index:60;transform:scale(0.7)"></i>
        <div class="w26-card" role="button" tabindex="0" aria-label="Flip the card">
          <div class="w26-card__face">
            <div class="w26-card__photo"><img src="${esc(sized(m.user.avatar, 460))}" alt="" crossorigin="anonymous"></div>
            ${spine}
            <h3 class="w26-card__name" data-fit="28" style="font-size:${size}px">${esc(name)}</h3><i class="w26-card__rule"></i>
            <dl class="w26-card__stats">${a.stats.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
            <i class="w26-card__glitter"></i>
          </div>
          <div class="w26-card__face w26-card__face--back">
            ${spine}
            <h3 class="w26-card__name" data-fit="24" style="font-size:${name.split(' ').length > 2 ? 44 : 60}px;line-height:${name.split(' ').length > 2 ? 42 : 60}px">${esc(name).replace(/ /g, '<br>')}</h3><i class="w26-card__rule"></i>
            <dl class="w26-card__stats">${back.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
          </div>
        </div>
      </div>
      <p class="w26-body rw-tagline"${R('fade')}><b>${esc(a.name)}.</b> ${esc(a.tagline)}</p>
      <p class="w26-hint rw-hint"${R('fade')}${D(1600)}>Tap the card to flip it${a.estimated ? ' · based on public activity' : ''}</p>`,
  });
}

export function aura(m) {
  const n = m.totals.contributions ?? m.totals.contributionsEstimate;
  const langs = m.languages.filter((l) => l.share >= 0.03).length;
  return page({
    id: 'aura', theme: 'lilac', art: 'portal', timer: 3200,
    body: `<div class="w26-portal"></div><div class="rw-over">
      <p class="w26-eyebrow"${R()}>Your ${m.year} aura</p>
      <h2 class="w26-h rw-aura" data-fit="15"${R('title')}>${m.aura.sentence.split(' ').map((w) => `<span class="rw-nw">${esc(w)}</span>`).join(' ')}</h2>
      <p class="w26-body"${R('fade')}>Built from ${n != null ? `<b>${fmt(n)}</b> contributions, ` : ''}${langs ? `<b>${plural(langs, 'language')}</b> ` : ''}and one very full year.</p></div>`,
  });
}

// ---------- public pages ----------
export function identity(m) {
  const joined = new Date(m.user.createdAt);
  const years = Math.floor((Date.now() - joined) / (365.25 * 864e5));
  const months = Math.floor((Date.now() - joined) / (30.44 * 864e5));
  const useYears = years >= 1;
  return page({
    id: 'identity', theme: 'lilac', glows: true, edge: true, timer: 0, bodyCls: 'w26-story__body--count',
    body: `<div class="w26-count"><p class="w26-label"${R()}>${useYears ? 'Your years on GitHub' : 'Your months on GitHub'}</p>
      <p class="w26-hero"${R()} data-w26-count="${useYears ? years : Math.max(1, months)}">0</p></div>
      <p class="w26-body"${R('fade')}${D(1450)}>Since <b>${joined.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}</b>. <b>${plural(m.user.followers, 'follower')}</b> and <b>${plural(m.user.publicRepos, 'public repo')}</b> later, here you are.</p>`,
  });
}

// Staged count for the big total: four steps with praise words, like the study's minutes page, scaled to the total.
function stagedCount(m, { id, theme, art, unit, body, grid }) {
  const n = m.totals.contributions ?? m.totals.contributionsEstimate;
  const estimated = m.totals.contributions == null;
  if (n == null) return null;
  return page({
    id, theme, art, timer: n >= 50 ? 7500 : 0, bodyCls: 'w26-story__body--count rw-stagedpage',
    body: `<div class="w26-count">
        <p class="w26-label w26-label--praise" data-count-label${R()}>${n >= 50 ? 'Warming up' : 'Your year in moves'}</p>
        <p class="w26-hero w26-hero--stat"${R()} ${n >= 50 ? `data-rw-staged="${n}"` : `data-w26-count="${n}"`}>0</p>
        <p class="w26-h"${R()}>${unit}</p></div>
      ${grid ? `<div class="rw-grid"${R('fade')}${D(n >= 50 ? 6400 : 1800)}>${grid}</div>` : ''}
      <p class="w26-body"${R('fade')}${D(n >= 50 ? 6600 : 2000)}>${body}</p>
      ${estimated ? note('Estimated from the public activity we could see', n >= 50 ? 6800 : 2200) : ''}`,
  });
}

export function yearInMoves(m) {
  const t = m.totals;
  return stagedCount(m, {
    id: 'moves', theme: 'lilac', art: 'blobs', unit: 'contributions',
    body: t.prs ? `You opened <b>${plural(t.prs, 'pull request')}</b> along the way.` : 'Every square on your graph, added up.',
  }) || page({
    id: 'moves', theme: 'lilac', art: 'blobs', timer: 2600,
    body: `<h2 class="w26-h"${R('title')}>Your year happened<br>off the public record</h2>
      <p class="w26-body"${R('fade')}>Connect with a token to count your private work too.</p>`,
  });
}

export function greatestHits(m) {
  const repos = m.topRepos.slice(0, 5);
  if (!repos.length) return null;
  const byStars = m.topReposBasis === 'stars';
  const byActivity = m.topReposBasis === 'activity';
  const value = (r) => (byActivity ? `${fmt(r.commits + r.prs)}` : byStars ? `★ ${fmt(r.stars)}` : r.language || '');
  const top = repos[0];
  const written = top.language ? `Written mostly in ${top.language}.` : '';
  const desc = top.description ? top.description.replace(/\s+/g, ' ').trim().slice(0, 90) + (top.description.length > 90 ? '…' : '') : '';
  const hint = byActivity ? `${plural(top.commits, 'commit')} and ${plural(top.prs, 'pull request')} this year. ${written}`.trim()
    : byStars ? (desc || written || 'Your most-starred repo.') : `Last pushed ${shortDate(top.pushed.slice(0, 10))}. ${written}`.trim();
  return page({
    id: 'hits', theme: 'gold', art: 'stars', timer: 3400,
    bodyCls: 'w26-story__body--top rw-listpage',
    body: `<h2 class="w26-h w26-h--sm rw-listtitle"${R('title')}>${byStars || byActivity ? 'Your greatest hits' : 'Your most-touched repos'}</h2>
      ${rankRows(repos.map((r) => ({ name: r.name, html: pn(r.name, r.maskName), value: value(r) })), { hint, icon: byActivity ? COMMIT_ICON : '' })}
      ${privToggle(m)}
      ${note(byActivity ? 'Ranked by commits and pull requests' : byStars ? 'Ranked by stars' : 'Ranked by your latest pushes', 900)}`,
  });
}

export function openSourceAura(m) {
  const s = m.stars;
  if (!s.total) {
    const r = m.oldestRepo;
    if (!r) return null;
    const age = new Date().getUTCFullYear() - new Date(r.created).getUTCFullYear();
    return page({
      id: 'osaura', theme: 'gold', art: 'starsAlt', timer: 2800,
      body: `<p class="w26-eyebrow"${R()}>Your longest-running idea</p>
        <h2 class="w26-h w26-h--light"${R('title')}><b>${esc(r.name)}</b><br>${age >= 1 ? `turned ${plural(age, 'year')} old` : 'is brand new'}</h2>
        <p class="w26-body"${R('fade')}>Stars come and go. Repos that stick around are the real flex.</p>`,
    });
  }
  const line = s.total >= 1000 ? 'Your repositories had a pretty good year.' : s.total >= 50 ? 'People noticed.' : 'Every star is a stranger saying thanks.';
  return page({
    id: 'osaura', theme: 'gold', art: 'starsAlt', timer: 3600,
    body: `<p class="w26-eyebrow"${R()}>Your open source aura</p>
      <h2 class="w26-h w26-h--light"${R('title')}>Your repos have collected<br><b>${plural(s.total, 'star')}</b></h2>
      <dl class="w26-stats rw-stats"${R()}>
        <div><dt>Forks</dt><dd>${fmt(s.forks)}</dd></div>
        <div><dt>Starred repos</dt><dd>${fmt(s.starredRepos)}</dd></div>
      </dl>
      <p class="w26-body"${R('fade')}>${line}</p>
      ${note('Across all your public repos, all time', 1300)}`,
  });
}

export function community(m) {
  const t = m.totals;
  if (t.prs == null) {
    const ratio = m.user.following ? m.user.followers / m.user.following : m.user.followers;
    return page({
      id: 'community', theme: 'lime', art: 'arcs', timer: 3000,
      body: `<p class="w26-eyebrow"${R()}>Your community</p>
        <h2 class="w26-h w26-h--light"${R('title')}><b>${plural(m.user.followers, 'person', 'people')}</b><br>follow your work</h2>
        <p class="w26-body"${R('fade')}>You follow <b>${fmt(m.user.following)}</b>. ${ratio >= 2 ? 'The audience is bigger than the timeline.' : 'Pretty even trade.'}</p>`,
    });
  }
  const line = t.prs === 0 ? 'Your PR count is a clean slate. Next year is wide open.'
    : t.prsExternal >= 10 ? `<b>${fmt(t.prsExternal)}</b> of them went to other people’s projects.`
    : t.prsMerged / Math.max(1, t.prs) >= 0.8 ? `<b>${pct(t.prsMerged / t.prs)}</b> got merged. That’s a strong hit rate.` : 'You weren’t building alone.';
  return page({
    id: 'community', theme: 'lime', art: 'arcs', timer: 3600,
    body: `<p class="w26-eyebrow"${R()}>Your community</p>
      <h2 class="w26-h w26-h--light"${R('title')}>You opened<br><b>${plural(t.prs, 'pull request')}</b></h2>
      <dl class="w26-stats rw-stats"${R()}>
        <div><dt>Merged</dt><dd>${fmt(t.prsMerged)}</dd></div>
        <div><dt>To other repos</dt><dd>${fmt(t.prsExternal)}</dd></div>
        <div><dt>Issues opened</dt><dd>${fmt(t.issues)}</dd></div>
        <div><dt>Followers</dt><dd>${fmt(m.user.followers)}</dd></div>
      </dl>
      <p class="w26-body"${R('fade')}>${line}</p>
      ${note('Public pull requests and issues', 1300)}`,
  });
}

export function timeline(m) {
  const c = m.createdThisYear;
  if (!c.length) {
    const r = m.oldestRepo;
    return page({
      id: 'timeline', theme: 'lilac', art: 'fan', timer: 2800,
      body: `<p class="w26-eyebrow"${R()}>Your ${m.year} timeline</p>
        <h2 class="w26-h"${R('title')}>No new repos.<br>Just better old ones.</h2>
        <p class="w26-body"${R('fade')}>${r ? `Your oldest, <b>${esc(r.name)}</b>, has been around since <b>${new Date(r.created).getUTCFullYear()}</b>.` : 'Focus is a feature.'}</p>`,
    });
  }
  const rows = c.slice(0, 5).map((r) => ({ name: r.name, value: MONTHS[new Date(r.created).getUTCMonth()].slice(0, 3) }));
  const starred = m.stars.starredRepos;
  return page({
    id: 'timeline', theme: 'lilac', glows: true, timer: 3400, bodyCls: 'w26-story__body--top rw-listpage',
    body: `<h2 class="w26-h w26-h--sm rw-listtitle"${R('title')}>You started ${plural(c.length, 'new repo')}</h2>
      ${rankRows(rows, { hint: `Born in ${MONTHS[new Date(c[0].created).getUTCMonth()]}${c[0].language ? ` · ${c[0].language}` : ''}` })}
      ${c.length > starred && starred > 0 ? `<p class="w26-body"${R('fade')}>You created more repositories than got starred. Builders build.</p>` : ''}
      ${note('Newest first', 1000)}`,
  });
}

// ---------- connected pages ----------
export function universe(m) {
  const t = m.totals;
  const grid = `<dl class="w26-stats rw-stats">
    <div><dt>Commits</dt><dd>${fmt(t.commits)}</dd></div><div><dt>Pull requests</dt><dd>${fmt(t.prs)}</dd></div>
    <div><dt>Issues</dt><dd>${fmt(t.issues)}</dd></div><div><dt>Reviews</dt><dd>${fmt(t.reviews)}</dd></div></dl>`;
  const body = t.restricted ? `Including <b>${fmt(t.restricted)}</b> in private repos.` : `You made <b>${fmt(t.contributions)}</b> moves this year.`;
  return stagedCount(m, { id: 'universe', theme: 'lilac', art: 'blobs', unit: 'contributions', body, grid });
}

export function mainCharacter(m) {
  const r = m.topRepos[0];
  if (!r) return null;
  const initials = r.masked || r.private ? '🔒' : r.name.replace(/[^A-Za-z0-9]/g, ' ').trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
  return page({
    id: 'main', theme: 'coral', art: 'rings', timer: 3600,
    bodyCls: 'w26-story__body--top rw-mainpage',
    body: `<div class="rw-repo-cover"${R('tile')}><span>${esc(initials)}</span><small>${esc(r.language || '')}</small></div>
      <div class="w26-songmeta">
        <p class="w26-eyebrow"${R()}>Your main character repo</p>
        <h2 class="w26-h"${R()}>${pn(r.name, r.maskName)}</h2>
        <p class="w26-body w26-body--strong"${R()}>${esc([r.language, r.private ? 'Private' : ''].filter(Boolean).join(' · '))}</p>
        <p class="w26-body"${R('fade')}${D(650)}>You spent a suspicious amount of time here: <b>${plural(r.commits, 'commit')}</b>${r.prs ? ` and <b>${plural(r.prs, 'pull request')}</b>` : ''}.</p>
        ${r.private ? privToggle(m) : ''}
      </div>`,
  });
}

export function plotTwist(m) {
  const d = m.derived;
  if (!d || !d.total) return null;
  const ratio = d.monthAvg ? d.bestMonthCount / d.monthAvg : 0;
  const bars = d.months.map((v, i) => {
    const off = i < d.firstMonth || i > d.lastMonth;
    return `<div class="rw-bar${i === d.bestMonth ? ' is-best' : ''}${off ? ' is-off' : ''}" style="--h:${(v / Math.max(1, d.bestMonthCount)).toFixed(3)};--i:${i}"><i></i><span>${MONTHS[i][0]}</span></div>`;
  }).join('');
  const flat = ratio < 1.5;
  return page({
    id: 'twist', theme: 'lime', art: 'arcs', timer: 3800,
    body: `<p class="w26-eyebrow"${R()}>The plot twist</p>
      <h2 class="w26-h${flat ? '' : ' w26-h--lg'}"${R('title')}>${flat ? 'You were remarkably<br>consistent' : `<b>${MONTHS[d.bestMonth]}.</b><br>What happened to you?`}</h2>
      <div class="rw-bars"${R()}>${bars}</div>
      <p class="w26-body"${R('fade')}>${flat ? `No month beat your average by half. <b>${MONTHS[d.bestMonth]}</b> edged it with <b>${fmt(d.bestMonthCount)}</b>.` : `<b>${fmt(d.bestMonthCount)}</b> contributions, <b>${ratio.toFixed(1)}×</b> your monthly average.`}${d.bestDay ? ` Biggest day: <b>${shortDate(d.bestDay.date)}</b>, with <b>${fmt(d.bestDay.count)}</b>.` : ''}</p>`,
  });
}

export function hoursPage(m) {
  const h = m.hours;
  if (!h || h.samples < 20) {
    const d = m.derived;
    if (!d) return null;
    const max = Math.max(...d.weekdays, 1);
    return page({
      id: 'hours', theme: 'lilac', art: 'fan', timer: 3200,
      body: `<p class="w26-eyebrow"${R()}>Your rhythm</p>
        <h2 class="w26-h w26-h--light"${R('title')}>Your busiest day was<br><b>${DAYS[d.bestWeekday]}</b></h2>
        <div class="rw-bars rw-bars--week"${R()}>${d.weekdays.map((v, i) => `<div class="rw-bar${i === d.bestWeekday ? ' is-best' : ''}" style="--h:${(v / max).toFixed(3)};--i:${i}"><i></i><span>${DAYS[i].slice(0, 3)}</span></div>`).join('')}</div>
        <p class="w26-body"${R('fade')}>${d.bestWeekday === 0 ? 'Your Sunday commits say everything about your work-life balance.' : d.weekendShare >= 0.3 ? 'Weekends were not off-limits.' : 'You kept a tidy work week.'}</p>`,
    });
  }
  const max = Math.max(...h.hours, 1);
  const owl = h.nightShare >= 0.3;
  const line = owl ? `<b>${pct(h.nightShare)}</b> of your commits landed after 10 PM. Sleep is a suggestion.`
    : h.peakHour < 11 ? 'Coffee first, then commits. You’re a morning shipper.'
    : h.peakHour < 18 ? 'You mostly kept office hours. Respect.' : 'Evenings were your prime time.';
  return page({
    id: 'hours', theme: 'lilac', art: 'fan', timer: 3600,
    body: `<p class="w26-eyebrow"${R()}>Your coding hours</p>
      <h2 class="w26-h w26-h--light"${R('title')}>Your peak hour was<br><b>${hourLabel(h.peakHour)}</b></h2>
      <div class="rw-bars rw-bars--day"${R()}>${h.hours.map((v, i) => `<div class="rw-bar${i === h.peakHour ? ' is-best' : ''}" style="--h:${(v / max).toFixed(3)};--i:${i}"><i></i><span>${i % 6 === 0 ? hourLabel(i).replace(' ', '') : ''}</span></div>`).join('')}</div>
      <p class="w26-body"${R('fade')}>${line}</p>
      ${note(m.hoursBasis, 1300)}`,
  });
}

export function collab(m) {
  const c = m.collab;
  const solo = !c || (!c.reviewed && !c.people && !c.externalMerged && !c.contributedTo);
  if (solo) {
    return page({
      id: 'collab', theme: 'coral', art: 'rings', timer: 3000,
      body: `<p class="w26-eyebrow"${R()}>Your collab era</p>
        <h2 class="w26-h"${R('title')}>A one-person<br>studio</h2>
        <p class="w26-body"${R('fade')}>No reviews, no committees. <b>${plural(m.topRepos.length, 'repo')}</b> moved because you moved them.</p>`,
    });
  }
  const t = m.totals;
  const line = t.prs && t.reviews ? `You opened <b>${fmt(t.prs)}</b> PRs and reviewed <b>${fmt(t.reviews)}</b>.${t.reviews >= t.prs * 2 ? ' Twice the reviewer you are author.' : ''}` : 'You weren’t building alone.';
  return page({
    id: 'collab', theme: 'coral', art: 'rings', timer: 3600,
    body: `<p class="w26-eyebrow"${R()}>Your collab era</p>
      <h2 class="w26-h"${R('title')}>You weren’t<br>building alone</h2>
      <dl class="w26-stats rw-stats"${R()}>
        <div><dt>PRs reviewed</dt><dd>${fmt(c.reviewed)}</dd></div>
        <div><dt>People you reviewed</dt><dd>${fmt(c.people)}</dd></div>
        <div><dt>PRs merged</dt><dd>${fmt(c.merged)}</dd></div>
        <div><dt>Repos you joined</dt><dd>${fmt(c.contributedTo)}</dd></div>
      </dl>
      <p class="w26-body"${R('fade')}>${line}</p>`,
  });
}

export function wins(m) {
  let w = m.wins.slice(0, 3);
  const d = m.derived;
  if (!w.length && d) {
    w = [
      d.bestDay && { label: 'Your biggest day', title: shortDate(d.bestDay.date), detail: `${plural(d.bestDay.count, 'contribution')} in one day` },
      d.longestStreak && { label: 'Your longest streak', title: plural(d.longestStreak, 'day'), detail: d.longestStreakEnd ? `Ended ${shortDate(d.longestStreakEnd)}` : '' },
    ].filter(Boolean);
  }
  if (!w.length) return null;
  return page({
    id: 'wins', theme: 'coral', glows: true, timer: 4000, bodyCls: 'rw-winspage',
    body: `<h2 class="w26-h w26-h--sm"${R('title')}>Some commits mattered<br>more than others</h2>
      <ol class="rw-wins">${w.map((x) => `<li${R()}><p class="w26-eyebrow">${esc(x.label)}</p><p class="rw-wins__t">${pn(x.title, x.maskTitle)}</p><p class="rw-wins__d">${pn(x.detail, x.maskDetail)}</p></li>`).join('')}</ol>
      ${w.some((x) => x.maskTitle || x.maskDetail) ? privToggle(m) : ''}`,
  });
}

export function wild(m) {
  const p = m.prev, t = m.totals, d = m.derived;
  if (p && p.contributions) {
    const rows = [
      ['Contributions', p.contributions, t.contributions],
      ['Commits', p.commits, t.commits],
      ['Pull requests', p.prs, t.prs],
      ['Active days', p.activeDays, d?.activeDays],
    ].filter((r) => r[1] != null && r[2] != null);
    const up = t.contributions >= p.contributions;
    const delta = (a, b) => (a ? `${b >= a ? '+' : '−'}${Math.round(Math.abs(b - a) / a * 100)}%` : 'new');
    return page({
      id: 'wild', theme: 'lilac', glows: true, timer: 4200, bodyCls: 'rw-wildpage',
      body: `<p class="w26-eyebrow"${R()}>${m.year - 1} vs ${m.year}</p>
        <h2 class="w26-h"${R('title')}>${up ? 'You really didn’t<br>take a break' : 'Quality over<br>quantity'}</h2>
        <table class="rw-compare"${R()}><thead><tr><th></th><th>${m.year - 1}</th><th>${m.year}</th><th></th></tr></thead><tbody>
          ${rows.map(([k, a, b]) => `<tr><th>${k}</th><td>${fmt(a)}</td><td><b>${fmt(b)}</b></td><td class="${b >= a ? 'up' : 'down'}">${delta(a, b)}</td></tr>`).join('')}
        </tbody></table>
        ${d && d.averageStreak ? `<p class="w26-body"${R('fade')}>Your longest streak, <b>${plural(d.longestStreak, 'day')}</b>, was <b>${(d.longestStreak / d.averageStreak).toFixed(1)}×</b> your average streak.</p>` : ''}
        ${m.running ? note(`${m.year} so far, against all of ${m.year - 1}`, 1300) : ''}`,
    });
  }
  if (!d) return null;
  return page({
    id: 'wild', theme: 'lilac', art: 'rings', timer: 3400,
    body: `<p class="w26-eyebrow"${R()}>Your stats are wild</p>
      <h2 class="w26-h"${R('title')}>You vs you</h2>
      <dl class="w26-stats rw-stats"${R()}>
        <div><dt>Best month</dt><dd>${fmt(d.bestMonthCount)}</dd></div><div><dt>Average month</dt><dd>${fmt(d.monthAvg)}</dd></div>
        <div><dt>Longest streak</dt><dd>${fmt(d.longestStreak)}d</dd></div><div><dt>Average streak</dt><dd>${d.averageStreak.toFixed(1)}d</dd></div>
      </dl>
      <p class="w26-body"${R('fade')}>Your first year here, and already outdoing yourself.</p>`,
  });
}

// ---------- the share page ----------
export function sharePage(m) {
  // Public stories on the Worker also have a link preview image: Download then offers both.
  const previewMenu = m.mode === 'public' && document.querySelector('meta[name="rw-links"]')?.content === 'path';
  const langs = m.languages.slice(0, 3);
  const repos = m.topRepos.slice(0, 3);
  const big = m.totals.contributions ?? m.totals.contributionsEstimate;
  return {
    id: 'share',
    html: `<section class="w26-story rw-sharepage" data-theme="${m.theme}" data-w26-story data-bar="none" data-glows data-page="share">
      <div class="w26-story__body w26-story__body--top">
        <p class="w26-eyebrow rw-sharetitle"${R()}>This was my ${m.year} in code</p>
        <div class="rw-sharefit"${R('scale')}>${shareCardHTML(m, { langs, repos, big })}</div>
        <div class="rw-actions"${R('fade')}${D(500)}>
          ${previewMenu ? `<span class="rw-dlwrap"><button class="w26-pill" data-act="download" aria-haspopup="menu" aria-expanded="false">Download</button>
            <span class="rw-dlmenu" role="menu" hidden><button role="menuitem" data-act="dl-page">This page</button><button role="menuitem" data-act="dl-preview">Link preview</button></span></span>`
            : '<button class="w26-pill" data-act="download">Download card</button>'}
          <button class="w26-pill w26-pill--key" data-act="share">Share</button>
        </div>
        <div class="rw-actions rw-actions--sm"${R('fade')}${D(700)}>
          ${m.mode === 'public' ? '<button class="w26-pill w26-pill--sm rw-ghost" data-act="copy">Copy link</button>' : ''}
          <button class="w26-pill w26-pill--sm rw-ghost" data-act="replay">Replay</button>
          <button class="w26-pill w26-pill--sm rw-ghost" data-act="home">Start over</button>
        </div>
      </div>
    </section>`,
  };
}

export function shareCardHTML(m, { langs, repos, big }) {
  const [site, domain] = siteParts();
  const streak = m.derived?.longestStreak;
  return `<div class="w26-sharecard rw-sharecard" data-theme="${m.theme}">
    <canvas class="w26-sharecard__art" data-w26-field="rings"></canvas><i class="w26-grain"></i>
    <img class="w26-sharecard__photo rw-sharephoto" src="${esc(sized(m.user.avatar, 360))}" alt="" crossorigin="anonymous">
    <p class="rw-sharecard__who" data-fit="8">@${esc(m.user.login)}</p>
    <div class="w26-sharecard__cols"><div><h4>Top Languages</h4><ol>${(langs.length ? langs : [{ name: '–' }]).map((l, i) => `<li>${i + 1} ${esc(l.name)}</li>`).join('')}</ol></div>
      <div><h4>Top Repos</h4><ol>${(repos.length ? repos : [{ name: '–' }]).map((r, i) => `<li>${i + 1} ${esc(r.name)}</li>`).join('')}</ol></div></div>
    <div class="rw-sharecard__graph"><h4>${m.year} in contributions</h4>${graphSVG(m)}</div>
    <div class="w26-sharecard__stats"><div><h4>Contributions</h4><p class="w26-sharecard__big">${fmt(big)}</p></div><div><h4>Longest streak</h4><p class="w26-sharecard__big">${streak ? plural(streak, 'day') : '–'}</p></div></div>
    <div class="rw-sharecard__type"><h4>Dev type</h4><p>${esc(m.archetype.name.replace(/^The /, ''))}</p></div>
    <span class="w26-sharecard__foot"><span class="rw-site"><b>${esc(site)}</b><small>${esc(domain)}</small></span></span>
  </div>`;
}

// ---------- the sequences ----------
export function publicStory(m) {
  return [
    opening(m),
    identity(m),
    yearInMoves(m),
    dna(m, 'coral'),
    greatestHits(m) || openSourceAura(m),
    openSourceAura(m),
    calendarPage(m, 'lime'),
    plotTwist(m),
    hoursPage(m),
    community(m),
    personality(m),
    timeline(m),
    wild(m),
    aura(m),
    sharePage(m),
  ].filter(Boolean).filter((p, i, a) => a.findIndex((q) => q.id === p.id) === i);
}

export function connectedStory(m, shareModel = m) {
  return [
    opening(m),
    universe(m) || yearInMoves(m),
    dna(m, 'coral'),
    mainCharacter(m),
    greatestHits(m),
    openSourceAura(m),
    calendarPage(m, 'lime'),
    plotTwist(m),
    hoursPage(m),
    personality(m),
    collab(m),
    wins(m),
    wild(m),
    aura(m),
    sharePage(shareModel),
  ].filter(Boolean);
}
