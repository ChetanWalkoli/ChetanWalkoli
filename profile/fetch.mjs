import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const CONFIG_PATH = path.join(__dirname, 'config.json');
const DATA_DIR = path.join(__dirname, 'data');
const OUT_PATH = path.join(DATA_DIR, 'github.json');

const HEADERS = {
  'User-Agent': 'profile-cards-fetcher',
  Accept: 'application/vnd.github+json'
};

const USER_QUERY = `
  query($login: String!, $cursor: String) {
    user(login: $login) {
      login
      name
      avatarUrl
      createdAt
      followers {
        totalCount
      }
      pullRequests(states: [OPEN, CLOSED, MERGED]) {
        totalCount
      }
      issues(states: [OPEN, CLOSED]) {
        totalCount
      }
      contributionsCollection {
        totalCommitContributions
        restrictedContributionsCount
        totalPullRequestContributions
        totalIssueContributions
        totalPullRequestReviewContributions
        contributionCalendar {
          totalContributions
          weeks {
            contributionDays {
              date
              contributionCount
              contributionLevel
              weekday
            }
          }
        }
      }
      repositories(
        first: 100
        after: $cursor
        ownerAffiliations: OWNER
        privacy: PUBLIC
        orderBy: { field: UPDATED_AT, direction: DESC }
      ) {
        totalCount
        pageInfo {
          hasNextPage
          endCursor
        }
        nodes {
          name
          isFork
          stargazerCount
          languages(first: 10, orderBy: { field: SIZE, direction: DESC }) {
            edges {
              size
              node {
                name
                color
              }
            }
          }
        }
      }
    }
  }
`;

async function graphqlRequest(token, query, variables) {
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: {
      ...HEADERS,
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ query, variables })
  });

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`GitHub GraphQL HTTP ${res.status}: ${body}`);
  }

  const json = await res.json();
  if (json.errors && json.errors.length > 0) {
    throw new Error(`GitHub GraphQL error: ${JSON.stringify(json.errors)}`);
  }
  return json.data;
}

async function fetchViaGraphql(token, login) {
  let cursor = null;
  let userSnapshot = null;
  const allRepos = [];

  do {
    const data = await graphqlRequest(token, USER_QUERY, { login, cursor });
    const user = data?.user;
    if (!user) {
      throw new Error(`GitHub user "${login}" not found.`);
    }
    if (!userSnapshot) {
      userSnapshot = user;
    }
    allRepos.push(...(user.repositories?.nodes ?? []));
    const pageInfo = user.repositories?.pageInfo;
    cursor = pageInfo?.hasNextPage ? pageInfo.endCursor : null;
  } while (cursor);

  const langSizes = new Map();
  let totalStars = 0;

  for (const repo of allRepos) {
    totalStars += repo.stargazerCount ?? 0;
    if (repo.isFork) continue;
    for (const edge of repo.languages?.edges ?? []) {
      const name = edge.node?.name;
      if (!name) continue;
      langSizes.set(name, (langSizes.get(name) ?? 0) + (edge.size ?? 0));
    }
  }

  const totalLangBytes = Array.from(langSizes.values()).reduce((sum, n) => sum + n, 0);
  const languages = Array.from(langSizes.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([name, size]) => ({
      name,
      size,
      percent: totalLangBytes > 0 ? Number(((size / totalLangBytes) * 100).toFixed(2)) : 0
    }));

  const cc = userSnapshot.contributionsCollection;
  return {
    fetchedAt: new Date().toISOString(),
    source: 'graphql',
    username: userSnapshot.login,
    name: userSnapshot.name,
    avatarUrl: userSnapshot.avatarUrl,
    createdAt: userSnapshot.createdAt,
    stats: {
      commits: (cc?.totalCommitContributions ?? 0) + (cc?.restrictedContributionsCount ?? 0),
      prs: Math.max(
        userSnapshot.pullRequests?.totalCount ?? 0,
        cc?.totalPullRequestContributions ?? 0
      ),
      issues: Math.max(
        userSnapshot.issues?.totalCount ?? 0,
        cc?.totalIssueContributions ?? 0
      ),
      stars: totalStars,
      repos: userSnapshot.repositories?.totalCount ?? allRepos.length,
      followers: userSnapshot.followers?.totalCount ?? 0
    },
    languages,
    totalLanguageBytes: totalLangBytes,
    calendar: cc?.contributionCalendar ?? { totalContributions: 0, weeks: [] }
  };
}

function parseContributionCalendarHtml(html) {
  const tooltipMap = new Map();
  for (const m of html.matchAll(/<tool-tip[^>]*for="([^"]+)"[^>]*>([\s\S]*?)<\/tool-tip>/g)) {
    const txt = m[2].replace(/\s+/g, ' ').trim();
    const numMatch = txt.match(/^(\d+)\s+contribution/);
    tooltipMap.set(m[1], numMatch ? Number(numMatch[1]) : 0);
  }

  const LEVEL_MAP = {
    '0': 'NONE',
    '1': 'FIRST_QUARTILE',
    '2': 'SECOND_QUARTILE',
    '3': 'THIRD_QUARTILE',
    '4': 'FOURTH_QUARTILE'
  };

  const days = [];
  for (const m of html.matchAll(/<td\b([^>]*)>/g)) {
    const attrs = m[1];
    const date = attrs.match(/data-date="([^"]+)"/)?.[1];
    const level = attrs.match(/data-level="([^"]+)"/)?.[1];
    const id = attrs.match(/id="([^"]+)"/)?.[1];
    if (!date || level === undefined) continue;
    const count = tooltipMap.get(id) ?? (level === '0' ? 0 : 1);
    days.push({
      date,
      contributionCount: count,
      contributionLevel: LEVEL_MAP[level] ?? 'NONE',
      weekday: new Date(`${date}T00:00:00Z`).getUTCDay()
    });
  }

  days.sort((a, b) => a.date.localeCompare(b.date));

  const weeks = [];
  let currentWeek = [];
  for (const day of days) {
    if (day.weekday === 0 && currentWeek.length > 0) {
      weeks.push({ contributionDays: currentWeek });
      currentWeek = [];
    }
    currentWeek.push(day);
  }
  if (currentWeek.length > 0) {
    weeks.push({ contributionDays: currentWeek });
  }

  const totalContributions = days.reduce((sum, d) => sum + d.contributionCount, 0);
  return { totalContributions, weeks };
}

async function fetchJsonSafe(url) {
  const res = await fetch(url, { headers: HEADERS });
  if (!res.ok) return null;
  return res.json();
}

async function fetchPublicWithoutToken(login) {
  const [contribRes, userJson, reposJson, prsJson, issuesJson, commitsJson] = await Promise.all([
    fetch(`https://github.com/users/${encodeURIComponent(login)}/contributions`, { headers: HEADERS }),
    fetchJsonSafe(`https://api.github.com/users/${encodeURIComponent(login)}`),
    fetchJsonSafe(`https://api.github.com/users/${encodeURIComponent(login)}/repos?per_page=100&type=owner`),
    fetchJsonSafe(`https://api.github.com/search/issues?q=author:${encodeURIComponent(login)}+type:pr`),
    fetchJsonSafe(`https://api.github.com/search/issues?q=author:${encodeURIComponent(login)}+type:issue`),
    fetchJsonSafe(`https://api.github.com/search/commits?q=author:${encodeURIComponent(login)}`)
  ]);

  if (!contribRes.ok) {
    throw new Error(`Public contributions HTTP ${contribRes.status}`);
  }

  const contribHtml = await contribRes.text();
  const calendar = parseContributionCalendarHtml(contribHtml);
  const repos = Array.isArray(reposJson) ? reposJson : [];
  const totalStars = repos.reduce((sum, r) => sum + (r.stargazerCount ?? r.stargazers_count ?? 0), 0);

  // Aggregate language byte sizes across owned non-fork public repos
  const owned = repos.filter((r) => !r.fork);
  const langSizes = new Map();
  const langResponses = await Promise.all(
    owned.map((r) => (r.languages_url ? fetchJsonSafe(r.languages_url) : Promise.resolve(null)))
  );

  let anyDetailedLangs = false;
  for (const map of langResponses) {
    if (!map || typeof map !== 'object') continue;
    for (const [lang, bytes] of Object.entries(map)) {
      if (typeof bytes === 'number' && bytes > 0) {
        anyDetailedLangs = true;
        langSizes.set(lang, (langSizes.get(lang) ?? 0) + bytes);
      }
    }
  }

  // Fallback to repo primary language size if unauthenticated /languages requests were rate-limited
  if (!anyDetailedLangs) {
    for (const r of owned) {
      if (r.language) {
        langSizes.set(r.language, (langSizes.get(r.language) ?? 0) + Math.max(1, r.size ?? 1));
      }
    }
  }

  const totalLangBytes = Array.from(langSizes.values()).reduce((sum, n) => sum + n, 0);
  const languages = Array.from(langSizes.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([name, size]) => ({
      name,
      size,
      percent: totalLangBytes > 0 ? Number(((size / totalLangBytes) * 100).toFixed(2)) : 0
    }));

  const prs = prsJson?.total_count ?? 0;
  const issues = issuesJson?.total_count ?? 0;
  const commits = commitsJson?.total_count ?? Math.max(0, calendar.totalContributions - prs - issues);

  return {
    fetchedAt: new Date().toISOString(),
    source: 'public',
    username: userJson?.login ?? login,
    name: userJson?.name ?? login,
    avatarUrl: userJson?.avatar_url ?? '',
    createdAt: userJson?.created_at ?? '',
    stats: {
      commits,
      prs,
      issues,
      stars: totalStars,
      repos: userJson?.public_repos ?? repos.length,
      followers: userJson?.followers ?? 0
    },
    languages,
    totalLanguageBytes: totalLangBytes,
    calendar
  };
}

async function main() {
  const configRaw = await fs.readFile(CONFIG_PATH, 'utf8');
  const config = JSON.parse(configRaw);
  const login = config.username;

  if (!login) {
    throw new Error('profile/config.json is missing "username".');
  }

  const token = process.env.GITHUB_TOKEN?.trim();
  let output;

  if (token) {
    output = await fetchViaGraphql(token, login);
  } else {
    console.log('No GITHUB_TOKEN found; fetching public GitHub profile & contribution calendar...');
    try {
      output = await fetchPublicWithoutToken(login);
    } catch (err) {
      console.log(`Could not fetch public GitHub data without token (${err.message}); exiting without error.`);
      return;
    }
  }

  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(OUT_PATH, `${JSON.stringify(output, null, 2)}\n`, 'utf8');
  console.log(
    `Saved GitHub data for ${login} (${output.source}, ${output.calendar.totalContributions} contributions) to ${path.relative(ROOT, OUT_PATH)}`
  );
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
