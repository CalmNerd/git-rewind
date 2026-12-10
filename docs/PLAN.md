# Git Rewind 2026: the plan

A year-in-code story for developers. Full-screen, vertical, one beat per page, built on the same design language as the
Wrapped '26 study in `assets/w26/` (tokens, field art, grain, motion grammar, pager, count-ups, rank lists, trading
card, share card). Every number on screen comes from GitHub. Nothing is invented, and anything estimated says so.

> **Naming.** The product name is a single constant (`BRAND` in `src/config.js`). It ships as **Git Rewind** because
> "Wrapped" is Spotify's mark. No Spotify name, logo, artwork, typeface or copy is used. The design study's own stand-in
> fonts (Archivo, Figtree) are open source.

## 1. Product shape

| | Public mode | Connected mode |
|---|---|---|
| Entry | Type a username | Paste a personal access token (read-only) |
| Auth | None. Unauthenticated REST (60 req/h per IP, search 10/min) | Token, sent only to `api.github.com` from the browser |
| Story | 11 pages + share card | 13 pages + share card |
| Data | REST: user, repos, search (PRs, issues, commits), public events; contribution calendar from the public profile graph | GraphQL `contributionsCollection` for 2026 and 2025, repo languages, commit history samples |
| Private work | Never seen | Counted in totals. Private repo names show in the person's own story by default (an on-page switch hides them, rendering "A private repo"); they **never appear on the share card or any download** |

Both modes produce the same normalised `Rewind` model (section 4), so they share one story engine, one look and one
share card. When a piece of data is missing, the page swaps to another true story instead of showing a locked page.

There is no server. The site is static (plain ES modules, no build step) and can be hosted on GitHub Pages or any
static host. The token never leaves the browser except to GitHub, is kept in memory only, and is never stored.

OAuth needs a server-side secret, so v1 uses a token. Swapping in an OAuth exchange later only changes where the token
comes from (section 9).

## 2. Screens

Themes rotate by chapter (lilac, coral, lime), never repeating in adjacent chapters. Field kinds vary page to page, and
never the same kind three pages in a row. Every page follows the measured grammar: push in, hero rises, siblings at
100 ms, body fades at 800 ms, timer line, then the controls.

### Public mode: 11 pages + share

| # | Page | Template | Theme / art | What it shows | Source | Fallback when missing |
|---|---|---|---|---|---|---|
| 1 | The opening | Teaser | lilac / arcs | Avatar, "@login, 2026 had a lot of you in it." | `GET /users/{u}` | n/a |
| 2 | Your GitHub identity | Hero count | lilac / rings | Years on GitHub (count-up), then followers, public repos, joined date | `/users/{u}` | n/a (always present) |
| 3 | Your year in moves | Hero count, staged | lilac / blobs | Contributions in 2026, staged count with praise tiers | Profile contribution calendar | Sum of public commits + PRs + issues from search, labelled "public activity we could see" |
| 4 | Your programming DNA | Ranked list | coral / glows | Top 5 languages with share | Primary language of each owned, non-fork repo pushed in 2026 | All owned repos ever, labelled; if no languages at all, "Your favourite file type is a README" page from repo descriptions count |
| 5 | Your greatest hits | Ranked list | coral / glows | Top 5 public repos by stars, active row = #1 with star count | `/users/{u}/repos` | If no stars at all: top 5 by most recent push, titled "Your most-touched repos" |
| 6 | Your open source aura | Stat | coral / rings | Stars received, forks, repos with ≥1 star | repos | If 0 stars: "Your most-forked idea" or "Your longest-lived repo" (age) |
| 7 | Your contribution calendar | Heatmap | lime / none (glows) | Heatmap, active days, longest streak, best month, best weekday | Profile calendar | Last-90-days heatmap from public events, labelled "last 90 days of public pushes" |
| 8 | Your community | Stat grid | lime / arcs | PRs opened, PRs merged, issues opened, PRs to other people's repos | Search API (4 queries) | If search is rate-limited: followers, following and follower/following ratio |
| 9 | Your developer personality | Trading card | glows | Archetype card with its two deciding stats on the front, four facts on the back | Archetype engine (section 5) | Always has a result (default archetype) |
| 10 | Your 2026 timeline | Ranked list | lilac / fan | Repos created in 2026 by month, newest first | repos `created_at` | If none created: "Your oldest repo still standing" with its age |
| 11 | Your developer aura | Teaser + aura | lilac / portal | One generated sentence ("A TypeScript-powered, weekend, multi-project builder.") | Aura composer | Always present |
| — | Share card | Carousel / poster | archetype theme | 9:16 poster + Download / Share / Copy link | Model | Always present |

### Connected mode: 13 pages + share

| # | Page | Template | Theme / art | What it shows | Source | Fallback when missing |
|---|---|---|---|---|---|---|
| 1 | The opening | Teaser | lilac / arcs | Avatar, name, year | `viewer` | n/a |
| 2 | Your coding universe | Hero count, staged | lilac / blobs | Total contributions (staged count), then commits, PRs, issues, reviews | `contributionsCollection.contributionCalendar.totalContributions`, `total*Contributions`, `restrictedContributionsCount` | n/a |
| 3 | Your programming DNA | Ranked list | coral / glows | Top 5 languages weighted by commits | `commitContributionsByRepository{repository{languages{edges{size}}}}` × commit count | Owned repos' primary languages |
| 4 | Your main character repo | Media card | coral / rings | The repo you committed to most: commits, PRs, stars, language. Private ones are masked | `commitContributionsByRepository` + `pullRequestContributionsByRepository` | If no commits: repo with most PRs; if neither, the most-starred owned repo |
| 5 | Your contribution calendar | Heatmap | lime / glows | Heatmap, active days, longest streak, best month, best weekday | `contributionCalendar.weeks` | n/a |
| 6 | Your greatest hits | Ranked list | lime / glows | Top 5 repos by commits + PRs | ByRepository lists | Fewer than 5 rows is fine; with 1 or 0, swap to "Your repos by stars" |
| 7 | The plot twist | Stat + bars | coral / arcs | Busiest month vs average month, biggest single day | Calendar | If the year is flat (best month < 1.5× average): "You were remarkably consistent" with the spread |
| 8 | Your coding hours | Clock bars | lilac / fan | Commits by hour of day, peak hour, after-midnight share | `history(author, since, until)` on your top 5 repos (up to 100 commits each), local time | If < 20 timestamps: busiest weekday from the calendar |
| 9 | Your developer personality | Trading card | glows | Archetype card | Archetype engine | Always has a result |
| 10 | Your collab era | Stat grid | coral / rings | PRs reviewed, people you reviewed for, PRs merged, repos you contributed to that you don't own | `pullRequestReviewContributions`, `pullRequestContributions`, `repositoriesContributedTo` | If solo all year: "A one-person studio", repos you own and ship alone |
| 11 | Your biggest wins | Ranked list | lime / blobs | Biggest merged PR (lines), most-starred repo you got a PR merged into, first contributions to new repos | `pullRequestContributions{pullRequest{additions,deletions,merged,repository}}` | If no merged PRs: biggest commit-day and longest streak |
| 12 | Your stats are wild | Comparison | lilac / rings | 2026 vs 2025: contributions, commits, PRs, active days; longest streak vs average streak | Second `contributionsCollection` for 2025 | If the account is new: this year vs your own month average |
| 13 | Your developer aura | Aura | lilac / portal | Generated sentence | Aura composer | Always present |
| — | Share card | Poster | archetype theme | Same as public, plus private-contribution count if any | Model | Always present |

"Replay" on the share page restarts the story; "Start over" goes back to the landing page.

## 3. Data sources

### Public mode (no token)

| Call | Used for | Cost |
|---|---|---|
| `GET /users/{u}` | profile, avatar, followers, following, public_repos, created_at | 1 |
| `GET /users/{u}/repos?type=owner&sort=pushed&per_page=100` (up to 3 pages) | languages, stars, forks, created/pushed dates | 1 to 3 |
| `GET /search/issues?q=author:{u} type:pr created:2026` | PRs opened | 1 search |
| `... type:pr is:merged created:2026` | PRs merged | 1 search |
| `... type:pr -user:{u} created:2026` | PRs to other people's repos | 1 search |
| `... type:issue created:2026` | issues opened | 1 search |
| `GET /users/{u}/events/public?per_page=100` (up to 3 pages) | recent hours/weekdays; calendar fallback | 1 to 3 |
| Contribution calendar: `https://github-contributions-api.jogruber.de/v4/{u}?y=2026` | daily counts from the public profile graph (GitHub's own page does not allow cross-origin reads) | 1 (third-party) |

About 10 to 14 calls, under the 60 per hour unauthenticated limit. A 403 with `x-ratelimit-remaining: 0` shows a
friendly page suggesting connected mode instead of failing the whole story.

Public commit totals are not taken from commit search: it misses squash-merges and private work, so the calendar is
the source of truth and the search sum is only a labelled fallback.

### Connected mode (token)

One GraphQL query for the year, one smaller one for 2025, and up to 5 history queries for commit times:

```graphql
query($from: DateTime!, $to: DateTime!) {
  viewer {
    login name avatarUrl createdAt
    followers { totalCount } following { totalCount }
    repositories(ownerAffiliations: OWNER, isFork: false, first: 100, orderBy: {field: STARGAZERS, direction: DESC}) {
      totalCount nodes { name isPrivate stargazerCount forkCount createdAt primaryLanguage { name color } }
    }
    repositoriesContributedTo(first: 100, contributionTypes: [COMMIT, PULL_REQUEST], includeUserRepositories: false) { totalCount }
    contributionsCollection(from: $from, to: $to) {
      totalCommitContributions totalPullRequestContributions totalIssueContributions
      totalPullRequestReviewContributions totalRepositoryContributions restrictedContributionsCount
      contributionCalendar { totalContributions weeks { contributionDays { date contributionCount } } }
      commitContributionsByRepository(maxRepositories: 25) {
        contributions { totalCount }
        repository { id nameWithOwner isPrivate stargazerCount owner { login } primaryLanguage { name color }
          languages(first: 6, orderBy: {field: SIZE, direction: DESC}) { edges { size node { name color } } } }
      }
      pullRequestContributionsByRepository(maxRepositories: 25) { contributions { totalCount } repository { nameWithOwner isPrivate } }
      pullRequestContributions(first: 100) { nodes { pullRequest { title additions deletions merged createdAt
        repository { nameWithOwner isPrivate stargazerCount owner { login } } } } }
      pullRequestReviewContributions(first: 100) { nodes { pullRequest { author { login } repository { isPrivate } } } }
    }
  }
}
```

Scopes: a classic token with `read:user` (public data) plus `repo` (private contributions) or a fine-grained token with
read access to metadata and contents. Without `repo`, private work arrives only as `restrictedContributionsCount`, which
we add to totals and show as "plus N private contributions".

## 4. The normalised model

```js
{
  mode, year, rangeLabel,                 // "Jan 1 to Dec 9" while the year is running
  user: { login, name, avatar, createdAt, followers, following, publicRepos },
  totals: { contributions, commits, prs, prsMerged, prsExternal, issues, reviews, reposCreated, restricted },
  calendar: [{ date, count }] | null, calendarBasis,
  languages: [{ name, share, color }], languageBasis,
  topRepos: [{ name, private, stars, forks, commits, prs, language }],   // by activity (connected) or stars (public)
  stars: { total, forks, starredRepos },
  hours: number[24] | null, hoursBasis, hourSamples,
  collab: { reviewed, people, contributedTo, externalMerged } | null,
  wins: [{ kind, title, detail }],
  prev: { contributions, commits, prs, activeDays } | null,
  createdThisYear: [{ name, month, language }],
  derived: { activeDays, longestStreak, averageStreak, bestMonth, bestMonthCount, monthAvg,
             bestWeekday, bestDay, weekendShare, nightShare, peakHour }
}
```

Every field may be `null`. A `null` never renders as 0: the page picks its fallback instead.

**Privacy rule (enforced in one place, `mask()` in `src/model.js`):** any repo with `isPrivate` becomes
`{ name: "A private repo", private: true }` before it reaches the model. PR titles from private repos are dropped. In connected mode the person can opt in ("Show my private repo names in my story") to see their own private names in the story; the share card and PNG are always built from the masked model. No
code, branch names or commit messages are ever requested.

## 5. Archetypes (from real metrics)

Each rule produces a score (metric divided by its threshold). The highest score at or above 1 wins; ties go to the
first in this list. If nothing reaches 1, **The Steady Builder** wins.

| Archetype | Rule | Needs | Tagline |
|---|---|---|---|
| The Night Owl | ≥ 35% of sampled commits between 22:00 and 04:00 local, with ≥ 20 samples | hours | Your best ideas show up after everyone logs off. |
| The Commit Machine | longest streak ≥ 30 days, or ≥ 250 active days, or ≥ 1,500 contributions | calendar | You treat the contribution graph like a to-do list. |
| The Open Source Hero | ≥ 10 merged PRs to repos you don't own, or ≥ 500 stars received | collab / stars | You build things that help people you'll never meet. |
| The Gatekeeper | ≥ 40 reviews and reviews ≥ PRs opened | reviews | Nothing ships until you say so. |
| The Serial Builder | ≥ 8 repos created this year | repos | New repositories are your love language. |
| The Weekend Warrior | ≥ 30% of contributions on Saturday or Sunday, with ≥ 50 contributions | calendar | Your Sunday commits say everything. |
| The Code Wizard | ≥ 5 languages with ≥ 5% share each | languages | Five languages, zero hesitation. |
| The Refactoring Wizard | ≥ 15 merged PRs with more lines deleted than added overall | wins | You left every codebase smaller than you found it. |
| The Steady Builder | default | — | Quiet, consistent, always shipping. |

Public mode runs the same rules on the data it has. Rules whose data is missing are skipped, so public archetypes are
labelled "based on public activity".

## 6. Copy rules

- Second person, short, no exclamation marks in headlines, sentence case.
- Funny lines appear only when the data supports them. Each has a condition, for example:
  - "You opened {prs} PRs and reviewed {reviews}." only if both > 0
  - "Your relationship with {lang} is getting serious." only if top language ≥ 40%
  - "{n} days where you couldn't leave the terminal." only if days with ≥ 10 contributions ≥ 5
  - "You created more repositories than you starred." only if true
  - "Your Sunday commits say everything about your work-life balance." only if Sunday is the best weekday
- Estimates carry a small caption: "Estimated from public repos", "Last 90 days of public pushes", "From your 500 most
  recent commits on your top repos".

## 7. Share card

- On screen: the study's 9:16 share card (avatar, top languages, top repos, two big stats, archetype, year lockup).
- Download: drawn to a 1080 × 1920 canvas (field art from the same `FieldArt` generator, grain, avatar, type in
  Archivo/Figtree) and saved as `git-rewind-2026-{login}.png`.
- Share: Web Share API with the PNG where supported, otherwise download. Copy link copies `?u={login}` for public mode
  only; connected stories are never linkable.
- The card never shows private repo names (they are already masked in the model).

## 8. Extras in v1

- **Coding soundtrack.** The sound button in the top bar plays a short generated loop (Web Audio, no files) keyed to
  the archetype: Night Owl dark synth pad, Serial Builder brighter arpeggio, Open Source Hero warm major chords, Code
  Wizard ambient fifths. Off until the person taps it.
- **Demo data.** `?demo=public` and `?demo=connected` run the full story on fixture data for design review and tests.

## 9. Later

- OAuth device flow or a tiny token-exchange worker in place of the pasted token.
- Rewind Battle: two public usernames side by side on one card.
- Year chips (2019 to 2026) using the study's year browser and streak warp.

## 10. Build order

1. Plan (this file).
2. Vendor the design system into `assets/w26/`; landing page; stage that scales the 402 × 874 frame to the viewport.
3. Data layer: `src/github/public.js`, `src/github/connected.js`, `src/model.js` (normalise, mask, derive).
4. `src/archetype.js`, `src/aura.js`.
5. `src/screens.js`: one builder per page with its fallbacks.
6. `src/share.js`: share page, canvas export, Web Share.
7. Fixtures and a Playwright smoke test that runs both modes end to end with the network mocked.

## 11. Changes after the first review

- **No music player idioms.** The now-playing pill and the list equaliser are gone. The active row of a list carries a
  code glyph instead: `</>` for languages, a star for repos ranked by stars, a commit node for repos ranked by activity.
- **Public mode grew to 14 pages + share.** It now also has the plot twist, the coding rhythm (from public pushes) and
  2025 vs 2026 (last year's public calendar plus a 2025 PR search).
- **Gold stars theme.** A fourth theme (`gold`) and a sixth field kind (`stars`, in `src/fields.js`) for the pages that
  count stars: Greatest hits and Open source aura, in both modes.
- **Every page can be shared.** A Share control mirrors Next in the bottom right and opens Download this page, Copy link
  and Share. Page images are rebuilt off screen from the masked model at 1005 × 2185 with a footer: the logo on the left,
  the site name on the right (`SITE_NAME` in `src/config.js`). The share card uses the same footer.

## 12. Link previews and SEO

- Public page links are `/u/<login>/<page>`. A Cloudflare Worker (`worker/index.js`) serves the same story to
  people and adds per-page title, description and an `og:image` drawn from public GitHub data (`worker/og.js`,
  words from `src/preview.js`), cached for a day.
- Token-mode links are the site itself with the generic `assets/og.jpg`; the token and private data never leave
  the browser.
- SEO: canonical, Open Graph, Twitter and `WebApplication` JSON-LD on the landing; `/sitemap.xml`, `/robots.txt`;
  `/u/` pages are `noindex, follow`.
