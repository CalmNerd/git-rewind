// The year's contribution graph as 53 week columns of 7 days, each day a level from 0 (none) to 4 (busiest),
// or -1 for days outside the year or not reached yet. Shared by the summary card (screen and PNG) and the
// summary link preview, so all three draw the same graph.
export function yearGraph(m) {
  const y = m.year;
  const counts = new Map((m.calendar || []).map((d) => [d.date, d.count]));
  const nonzero = [...counts.values()].filter((c) => c > 0).sort((a, b) => a - b);
  const q = (p) => nonzero.length ? nonzero[Math.min(nonzero.length - 1, Math.floor(p * nonzero.length))] : 1;
  const cuts = [q(0.25), q(0.5), q(0.75)];
  const level = (c) => (c <= 0 ? 0 : c <= cuts[0] ? 1 : c <= cuts[1] ? 2 : c <= cuts[2] ? 3 : 4);
  const start = new Date(Date.UTC(y, 0, 1));
  const first = new Date(start); first.setUTCDate(1 - start.getUTCDay()); // the Sunday on or before Jan 1
  const last = new Date(Date.UTC(y, 11, 31));
  const weeks = [];
  for (let d = new Date(first); d <= last; ) {
    const week = [];
    for (let i = 0; i < 7; i++, d.setUTCDate(d.getUTCDate() + 1)) {
      const iso = d.toISOString().slice(0, 10);
      week.push(d.getUTCFullYear() !== y || !counts.has(iso) ? -1 : level(counts.get(iso)));
    }
    weeks.push(week);
  }
  return weeks;
}

// Opacity of the key colour for each level; -1 (no data) is the faintest track.
export const LEVEL_ALPHA = { '-1': 0.07, 0: 0.14, 1: 0.38, 2: 0.6, 3: 0.82, 4: 1 };

// The graph as an SVG string in the current text colour (the card's key colour).
export function graphSVG(m, { width = 249, gap = 0.9 } = {}) {
  const weeks = yearGraph(m);
  const pitch = width / weeks.length, cell = pitch - gap, height = pitch * 7 - gap;
  const rects = weeks.map((w, x) => w.map((lv, y) => `<rect x="${(x * pitch).toFixed(2)}" y="${(y * pitch).toFixed(2)}" width="${cell.toFixed(2)}" height="${cell.toFixed(2)}" rx="0.8" fill-opacity="${LEVEL_ALPHA[lv]}"/>`).join('')).join('');
  return `<svg class="rw-graph" viewBox="0 0 ${width.toFixed(2)} ${height.toFixed(2)}" width="${width}" height="${height.toFixed(2)}" fill="currentColor" aria-hidden="true">${rects}</svg>`;
}
