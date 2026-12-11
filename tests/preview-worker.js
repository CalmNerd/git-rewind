// A test Worker that draws every page's preview card from the demo data, without calling GitHub.
// Run: npx wrangler dev -c tests/preview.wrangler.toml --port 8788, then open /og/<page>.png
import raw from './preview-sample.json';
import { fromPublic } from '../src/model.js';
import { previewFor } from '../src/preview.js';
import { drawCard } from '../worker/og.js';

export default {
  async fetch(request, env) {
    const page = new URL(request.url).pathname.match(/^\/og\/([a-z]+)\.png$/)?.[1];
    if (!page) return new Response('Try /og/osaura.png', { status: 404 });
    const r = structuredClone(raw);
    r.range = { from: new Date(r.range.from), to: new Date(r.range.to) };
    const m = fromPublic(r);
    const svg = async (path) => `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(await (await env.ASSETS.fetch(new Request(new URL(path, request.url)))).text())))}`;
    return drawCard({ card: previewFor(m, page), login: m.user.login, name: m.user.name, avatar: await svg('/assets/demo-avatar.svg'), site: 'GitRewind.mohitsingh.cloud',
      markUrl: await svg('/assets/mark-static.svg') });
  },
};
