// Connected mode: GraphQL with the person's token. The token is held in memory and sent only to api.github.com.
import { API, yearRange } from '../config.js';
import { ApiError } from '../util.js';

const YEAR_QUERY = `
query($from: DateTime!, $to: DateTime!) {
  viewer {
    id login name avatarUrl createdAt
    followers { totalCount } following { totalCount }
    repositories(ownerAffiliations: OWNER, isFork: false, first: 100, orderBy: {field: STARGAZERS, direction: DESC}) {
      totalCount
      nodes { name nameWithOwner isPrivate stargazerCount forkCount createdAt primaryLanguage { name color } }
    }
    repositoriesContributedTo(first: 1, contributionTypes: [COMMIT, PULL_REQUEST], includeUserRepositories: false) { totalCount }
    contributionsCollection(from: $from, to: $to) {
      totalCommitContributions totalPullRequestContributions totalIssueContributions
      totalPullRequestReviewContributions totalRepositoryContributions restrictedContributionsCount
      contributionCalendar { totalContributions weeks { contributionDays { date contributionCount } } }
      commitContributionsByRepository(maxRepositories: 25) {
        contributions { totalCount }
        repository {
          id nameWithOwner isPrivate stargazerCount forkCount owner { login } primaryLanguage { name color }
          languages(first: 6, orderBy: {field: SIZE, direction: DESC}) { edges { size node { name color } } }
        }
      }
      pullRequestContributionsByRepository(maxRepositories: 25) {
        contributions { totalCount }
        repository { id nameWithOwner isPrivate stargazerCount forkCount owner { login } primaryLanguage { name color } }
      }
      pullRequestContributions(first: 100) {
        nodes { pullRequest { title additions deletions merged createdAt
          repository { nameWithOwner isPrivate stargazerCount owner { login } } } }
      }
      pullRequestReviewContributions(first: 100) {
        nodes { pullRequest { author { login } repository { isPrivate } } }
      }
    }
  }
}`;

const PREV_QUERY = `
query($from: DateTime!, $to: DateTime!) {
  viewer { contributionsCollection(from: $from, to: $to) {
    totalCommitContributions totalPullRequestContributions totalIssueContributions restrictedContributionsCount
    contributionCalendar { totalContributions weeks { contributionDays { date contributionCount } } }
  } }
}`;

async function gql(token, query, variables) {
  let res;
  try {
    res = await fetch(API + '/graphql', {
      method: 'POST',
      headers: { Authorization: `bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ query, variables }),
    });
  } catch (e) {
    throw new ApiError('We could not reach GitHub. Check your connection and try again.', { kind: 'network' });
  }
  if (res.status === 401) throw new ApiError('GitHub did not accept that token. Check it has not expired.', { status: 401, kind: 'auth' });
  if (res.status === 403 || res.status === 429) throw new ApiError('GitHub is rate limiting this token. Try again in a few minutes.', { status: res.status, kind: 'ratelimit' });
  if (!res.ok) throw new ApiError(`GitHub answered ${res.status}.`, { status: res.status });
  const j = await res.json();
  if (j.errors && !j.data) throw new ApiError(j.errors[0]?.message || 'GitHub returned an error.', { kind: 'graphql' });
  return j.data;
}

// Commit times from the default branch of up to five repos, for the hours page. Partial errors are fine.
async function commitTimes(token, viewerId, repoIds, range) {
  if (!repoIds.length) return [];
  const parts = repoIds.slice(0, 5).map((id, i) => `
    r${i}: node(id: ${JSON.stringify(id)}) { ... on Repository { defaultBranchRef { target { ... on Commit {
      history(first: 100, since: $since, until: $until, author: {id: $author}) { nodes { committedDate } }
    } } } } }`);
  const q = `query($since: GitTimestamp!, $until: GitTimestamp!, $author: ID!) {${parts.join('\n')}}`;
  try {
    const d = await gql(token, q, { since: range.from.toISOString(), until: range.to.toISOString(), author: viewerId });
    const out = [];
    for (const k of Object.keys(d || {})) {
      const nodes = d[k]?.defaultBranchRef?.target?.history?.nodes || [];
      for (const n of nodes) out.push(n.committedDate);
    }
    return out;
  } catch (e) {
    return [];
  }
}

export async function fetchConnected(token, { year, onStep = () => {} } = {}) {
  const range = yearRange(year);
  const prevFrom = new Date(Date.UTC(range.from.getUTCFullYear() - 1, 0, 1));
  const prevTo = new Date(Date.UTC(range.from.getUTCFullYear() - 1, 11, 31, 23, 59, 59));
  onStep('Opening your year');
  const data = await gql(token, YEAR_QUERY, { from: range.from.toISOString(), to: range.to.toISOString() });
  const v = data.viewer;
  onStep('Looking back at last year');
  const prevP = gql(token, PREV_QUERY, { from: prevFrom.toISOString(), to: prevTo.toISOString() }).catch(() => null);
  onStep('Listening for your coding hours');
  const top = [...(v.contributionsCollection.commitContributionsByRepository || [])]
    .sort((a, b) => b.contributions.totalCount - a.contributions.totalCount)
    .map((r) => r.repository.id);
  const [prev, times] = await Promise.all([prevP, commitTimes(token, v.id, top, range)]);
  return { mode: 'connected', range, viewer: v, prev: prev?.viewer?.contributionsCollection || null, commitTimes: times };
}
