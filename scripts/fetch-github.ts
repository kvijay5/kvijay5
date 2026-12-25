export type ContributionLevel =
  | "NONE"
  | "FIRST_QUARTILE"
  | "SECOND_QUARTILE"
  | "THIRD_QUARTILE"
  | "FOURTH_QUARTILE";

export interface ContributionDay {
  date: string; // YYYY-MM-DD (UTC)
  contributionCount: number;
  contributionLevel: ContributionLevel;
}

export interface ContributionWeek {
  contributionDays: ContributionDay[];
}

export interface StreakInfo {
  count: number;
  start: string | null;
  end: string | null;
}

export interface RepoItem {
  name: string;
  nameWithOwner: string;
  description: string | null;
  url: string;
  stargazerCount: number;
  forkCount: number;
  primaryLanguage: {
    name: string;
    color: string | null;
  } | null;
}

export interface GitHubProfileData {
  username: string;
  name: string;
  followers: number;
  totalContributions: number;
  totalCommitContributions: number;
  totalPullRequestContributions: number;
  totalIssueContributions: number;
  totalRepositoryContributions: number;
  activeDays: number;
  maxDailyContributions: number;
  maxDailyDate: string | null;
  currentStreak: StreakInfo;
  longestStreak: StreakInfo;
  weeks: ContributionWeek[]; // last 52 weeks
  repos: RepoItem[]; // up to 6 pinned (backfilled with top non-fork repos)
  isPinned: boolean;
  generatedAt: string;
}

interface GraphQLResponse<T> {
  data?: T;
  errors?: Array<{ message: string }>;
}

interface GraphQLProfileResult {
  user: {
    login: string;
    name: string | null;
    followers: { totalCount: number };
    contributionsCollection: {
      totalCommitContributions: number;
      totalPullRequestContributions: number;
      totalIssueContributions: number;
      totalRepositoryContributions: number;
      contributionCalendar: {
        totalContributions: number;
        weeks: Array<{
          contributionDays: Array<{
            date: string;
            contributionCount: number;
            contributionLevel: ContributionLevel;
          }>;
        }>;
      };
    };
    pinnedItems: {
      nodes: Array<RepoItem | null>;
    };
    repositories: {
      nodes: Array<RepoItem | null>;
    };
  } | null;
}

const GITHUB_GRAPHQL_URL = "https://api.github.com/graphql";
const MS_PER_DAY = 86_400_000;

const PROFILE_QUERY = `
  query ProfileStats($login: String!, $from: DateTime!, $to: DateTime!) {
    user(login: $login) {
      login
      name
      followers {
        totalCount
      }
      contributionsCollection(from: $from, to: $to) {
        totalCommitContributions
        totalPullRequestContributions
        totalIssueContributions
        totalRepositoryContributions
        contributionCalendar {
          totalContributions
          weeks {
            contributionDays {
              date
              contributionCount
              contributionLevel
            }
          }
        }
      }
      pinnedItems(first: 6, types: [REPOSITORY]) {
        nodes {
          ... on Repository {
            name
            nameWithOwner
            description
            url
            stargazerCount
            forkCount
            primaryLanguage {
              name
              color
            }
          }
        }
      }
      repositories(
        first: 10
        ownerAffiliations: OWNER
        isFork: false
        privacy: PUBLIC
        orderBy: { field: STARGAZERS, direction: DESC }
      ) {
        nodes {
          name
          nameWithOwner
          description
          url
          stargazerCount
          forkCount
          primaryLanguage {
            name
            color
          }
        }
      }
    }
  }
`;

export function parseUtcDate(dateStr: string): number {
  const [y, m, d] = dateStr.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
}

export function formatUtcDate(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

export function calculateContributionStats(days: ContributionDay[]): {
  activeDays: number;
  maxDailyContributions: number;
  maxDailyDate: string | null;
  currentStreak: StreakInfo;
  longestStreak: StreakInfo;
} {
  const sorted = [...days].sort((a, b) => a.date.localeCompare(b.date));

  let activeDays = 0;
  let maxDailyContributions = 0;
  let maxDailyDate: string | null = null;

  let longest: StreakInfo = { count: 0, start: null, end: null };
  let runCount = 0;
  let runStart: string | null = null;
  let prevMs: number | null = null;

  for (const day of sorted) {
    const ms = parseUtcDate(day.date);

    if (day.contributionCount > 0) {
      activeDays += 1;

      if (day.contributionCount > maxDailyContributions) {
        maxDailyContributions = day.contributionCount;
        maxDailyDate = day.date;
      }

      if (prevMs !== null && ms - prevMs === MS_PER_DAY) {
        runCount += 1;
      } else {
        runCount = 1;
        runStart = day.date;
      }

      if (runCount >= longest.count) {
        longest = { count: runCount, start: runStart, end: day.date };
      }

      prevMs = ms;
    } else {
      runCount = 0;
      runStart = null;
      prevMs = null;
    }
  }

  // Current streak: walk backwards from the latest day.
  // Allow today to have 0 contributions if yesterday has > 0 (day still in progress).
  let current: StreakInfo = { count: 0, start: null, end: null };
  let idx = sorted.length - 1;
  if (idx >= 0 && sorted[idx].contributionCount === 0) {
    idx -= 1;
  }

  if (idx >= 0 && sorted[idx].contributionCount > 0) {
    const end = sorted[idx].date;
    let start = end;
    let count = 1;
    let expectedMs = parseUtcDate(end) - MS_PER_DAY;
    idx -= 1;

    while (idx >= 0) {
      const day = sorted[idx];
      const dayMs = parseUtcDate(day.date);
      if (dayMs === expectedMs && day.contributionCount > 0) {
        count += 1;
        start = day.date;
        expectedMs -= MS_PER_DAY;
        idx -= 1;
      } else {
        break;
      }
    }

    current = { count, start, end };
  }

  return {
    activeDays,
    maxDailyContributions,
    maxDailyDate,
    currentStreak: current,
    longestStreak: longest,
  };
}

export async function fetchGitHubProfile(
  username = "kvijay5",
  token = process.env.GITHUB_TOKEN
): Promise<GitHubProfileData> {
  if (!token || !token.trim()) {
    throw new Error(
      "Missing GITHUB_TOKEN environment variable. Export a token with read access or run `npm run generate:mock` to preview locally."
    );
  }

  const now = new Date();
  const to = now.toISOString();
  // Query slightly over 52 weeks so the calendar includes 52 complete/aligned weeks.
  const from = new Date(now.getTime() - 365 * MS_PER_DAY).toISOString();

  const response = await fetch(GITHUB_GRAPHQL_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token.trim()}`,
      "Content-Type": "application/json",
      "User-Agent": "kvijay5-profile-svg-generator",
    },
    body: JSON.stringify({
      query: PROFILE_QUERY,
      variables: { login: username, from, to },
    }),
  });

  if (!response.ok) {
    const body = await response.text().catch(() => "");
    throw new Error(
      `GitHub GraphQL API request failed (${response.status} ${response.statusText})${
        body ? `: ${body.slice(0, 300)}` : ""
      }`
    );
  }

  const json = (await response.json()) as GraphQLResponse<GraphQLProfileResult>;

  if (json.errors?.length) {
    throw new Error(
      `GitHub GraphQL API errors: ${json.errors.map((e) => e.message).join("; ")}`
    );
  }

  const user = json.data?.user;
  if (!user) {
    throw new Error(`GitHub user "${username}" was not found.`);
  }

  const collection = user.contributionsCollection;
  const allWeeks: ContributionWeek[] = collection.contributionCalendar.weeks;
  const weeks = allWeeks.slice(-52);
  const allDays = weeks.flatMap((w) => w.contributionDays);
  const totalContributions = allDays.reduce(
    (sum, d) => sum + d.contributionCount,
    0
  );

  const stats = calculateContributionStats(allDays);

  const pinned = user.pinnedItems.nodes.filter((r): r is RepoItem => r !== null);
  const topRepos = user.repositories.nodes.filter(
    (r): r is RepoItem => r !== null
  );

  const seen = new Set<string>();
  const repos: RepoItem[] = [];
  for (const repo of [...pinned, ...topRepos]) {
    if (seen.has(repo.nameWithOwner)) continue;
    seen.add(repo.nameWithOwner);
    repos.push(repo);
    if (repos.length === 6) break;
  }

  return {
    username: user.login,
    name: user.name?.trim() || user.login,
    followers: user.followers.totalCount,
    totalContributions,
    totalCommitContributions: collection.totalCommitContributions,
    totalPullRequestContributions: collection.totalPullRequestContributions,
    totalIssueContributions: collection.totalIssueContributions,
    totalRepositoryContributions: collection.totalRepositoryContributions,
    ...stats,
    weeks,
    repos,
    isPinned: pinned.length > 0,
    generatedAt: to,
  };
}
