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

Deploy by serving the repository root from any static host (GitHub Pages works as is).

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
