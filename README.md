# Git Rewind 2026

Your year in code, told as a full-screen vertical story: one beat per screen, huge type, counting numbers, a
developer personality card and a shareable poster. Every number comes from GitHub.

- **Public mode.** Type a username. No sign-in. 11 screens and a share card from GitHub's public REST API.
- **Connected mode.** Paste a read-only personal access token. 13 screens and a share card from GraphQL
  `contributionsCollection`: private totals, coding hours, reviews, biggest wins and last year vs this year.
  Private repository names never appear.

The plan, the screen list, the data source for every screen, the fallbacks and the archetype rules are in
[docs/PLAN.md](docs/PLAN.md).

## Run it

It is a static site with no build step.

```bash
python3 -m http.server 8765
# open http://localhost:8765            landing page
# open http://localhost:8765/?u=octocat  a public story
# open http://localhost:8765/?demo=connected  the full connected story on demo data
```

The site also runs from any static host at the domain root, but link previews per page need the Worker below.

## Deploy (Cloudflare Workers)

`wrangler.toml` serves the repo as static assets and runs `worker/index.js` in front of it. The Worker adds:

- **`/u/<login>/<page>` links.** Public stories copy these links. People who open one get the normal story. Link
  crawlers (X, LinkedIn, Slack, iMessage) get that page's title and description, and an `og:image` of
  `/og/<login>/<page>.png`.
- **Preview images.** 1200 × 630 PNGs drawn with Satori (`workers-og`) from the person's public GitHub data, in the
  story's fonts and theme colours. The data and the images are cached for a day.
- **Token stories** never reach the server (the token stays in the browser), so their links are the site itself
  with the generic preview `assets/og.jpg`. Nothing private is uploaded or stored.
- **SEO.** The landing gets absolute canonical, Open Graph and Twitter tags and `WebApplication` structured data.
  `/sitemap.xml` and `/robots.txt` are generated. `/u/` pages are `noindex, follow`, so search indexes the landing
  rather than thousands of thin profile pages.

```bash
npm install
npx wrangler login                     # once, opens the browser
npx wrangler deploy                    # prints the workers.dev URL
npx wrangler secret put GITHUB_TOKEN   # optional, recommended: see below
```

Then:

1. **Domain.** `wrangler.toml` already serves `gitrewind.mohitsingh.cloud` (the `routes` entry) and sets `SITE_URL`
   and `SITE_NAME` to it. The `mohitsingh.cloud` zone must be on the same Cloudflare account; on deploy Cloudflare
   adds the DNS record and certificate. Canonical URLs, the sitemap and preview links use `SITE_URL`.
2. **GitHub token (optional).** Without one, previews share GitHub's 60 requests an hour per IP, and one new person
   costs about 12 requests. A fine-grained token with no extra permissions (public data only) raises that to 5,000
   an hour. If GitHub refuses, the preview falls back to `assets/og.jpg`; the story itself is unaffected.
3. Submit `https://<your domain>/sitemap.xml` in Google Search Console, and check a link in LinkedIn's
   [Post Inspector](https://www.linkedin.com/post-inspector/) or by pasting it into a draft post on X.

### Rewind counter (optional)

The Worker can keep all-time counts in a D1 database: `/u/` link views (once per viewer per link per day),
finished stories (a story that reaches its summary card, once per developer per day) and unique developers.
Crawlers, link-preview fetchers and headless browsers are not counted. Usernames are never stored: only a salted
hash, to dedupe. `GET /api/stats` returns `{ devs, stories, linkViews }`, and the landing shows
"N devs have rewound their 2026". With no database bound, the counter is off and the line stays hidden.

```bash
npx wrangler d1 create git-rewind                        # prints a database_id
# paste that id into the [[d1_databases]] block in wrangler.toml and uncomment the block
npx wrangler d1 migrations apply git-rewind --remote     # creates the tables (migrations/0001_counts.sql)
npx wrangler secret put COUNT_SALT                       # optional: any random string, for the hashes
npx wrangler deploy
```

Local check: `npx wrangler dev` serves the whole thing on http://localhost:8787. To see every preview card on the
demo data without calling GitHub: `npx wrangler dev -c tests/preview.wrangler.toml --port 8788` and open
`/og/<page>.png` (for example `/og/osaura.png`).

## Test

```bash
python3 -m http.server 8765 &
NODE_PATH=$(npm root -g) node tests/smoke.mjs http://localhost:8765
```

The smoke test drives both modes end to end in Chromium with GitHub mocked by the fixtures in `fixtures/demo.js`,
checks that private names never render and that the token is never stored, downloads the share card, and walks the
error and fallback paths.

## Layout

| Path | What it is |
|---|---|
| `index.html` | Landing, loading, error and story views |
| `src/github/public.js` | Unauthenticated REST calls |
| `src/github/connected.js` | GraphQL calls with the token |
| `src/model.js` | Normalises both modes into one model, masks private repos, derives streaks, months and hours |
| `src/archetype.js`, `src/aura.js` | Developer personality and the one-line aura, from real metrics |
| `src/screens.js` | One builder per screen, each with its fallback |
| `src/share.js` | 1080 × 1920 PNG export and Web Share |
| `src/sound.js` | The generated coding soundtrack behind the sound button |
| `src/preview.js` | The words on each page's link-preview card |
| `worker/` | Cloudflare Worker: page links, preview images, SEO tags, sitemap, the rewind counter |
| `migrations/` | D1 tables for the counter |
| `assets/w26/` | The design system (tokens, components, behaviours) the story is built on |

## Notes

- Not affiliated with GitHub or Spotify. No Spotify name, logo, artwork or copy is used.
- Public mode reads the contribution calendar from the open-source
  [github-contributions-api](https://github.com/grubersjoe/github-contributions-api) mirror, because GitHub's own
  profile graph cannot be read cross-origin. If it is unavailable, the story falls back to the last 90 days of public
  events and labels the estimate.

## Credits

Made by [@CalmNrd](https://x.com/CalmNrd). Design language inspiration:
[spotify-wrapped-design-language](https://github.com/Dhaiwat10/spotify-wrapped-design-language).
