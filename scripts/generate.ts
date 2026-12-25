import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  calculateContributionStats,
  fetchGitHubProfile,
  formatUtcDate,
  type ContributionDay,
  type ContributionLevel,
  type ContributionWeek,
  type GitHubProfileData,
} from "./fetch-github.ts";
import { renderContributionsCardSvg } from "./render-contributions.ts";
import { renderHeaderSvg } from "./render-header.ts";
import { renderProjectsSvg } from "./render-projects.ts";

const USERNAME = "kvijay5";
const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
const ASSETS_DIR = resolve(SCRIPT_DIR, "..", "assets");

// Deterministic pseudo-random generator for stable local `--mock` previews.
function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function countToLevel(count: number): ContributionLevel {
  if (count <= 0) return "NONE";
  if (count <= 2) return "FIRST_QUARTILE";
  if (count <= 5) return "SECOND_QUARTILE";
  if (count <= 9) return "THIRD_QUARTILE";
  return "FOURTH_QUARTILE";
}

function createMockProfile(): GitHubProfileData {
  const rand = mulberry32(20261225);
  const now = new Date();
  const todayUtc = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate()
  );
  const dayOfWeek = new Date(todayUtc).getUTCDay();
  const endMs = todayUtc + (6 - dayOfWeek) * 86_400_000;
  const startMs = endMs - (52 * 7 - 1) * 86_400_000;

  const weeks: ContributionWeek[] = [];
  const allDays: ContributionDay[] = [];

  for (let w = 0; w < 52; w++) {
    const contributionDays: ContributionDay[] = [];

    for (let d = 0; d < 7; d++) {
      const ms = startMs + (w * 7 + d) * 86_400_000;
      const date = formatUtcDate(ms);
      const isFuture = ms > todayUtc;
      const isRecentStreak = !isFuture && todayUtc - ms <= 13 * 86_400_000;
      const isPeakSprint = (w >= 18 && w <= 22) || (w >= 39 && w <= 42);

      let count = 0;
      const roll = rand();
      if (isFuture) {
        count = 0;
      } else if (isRecentStreak) {
        count = 2 + Math.floor(rand() * 9);
      } else if (isPeakSprint) {
        count = roll > 0.1 ? 3 + Math.floor(rand() * 11) : 0;
      } else if (d === 0 || d === 6) {
        count = roll > 0.55 ? 1 + Math.floor(rand() * 6) : 0;
      } else {
        count = roll > 0.3 ? 1 + Math.floor(rand() * 9) : 0;
      }

      const day: ContributionDay = {
        date,
        contributionCount: count,
        contributionLevel: countToLevel(count),
      };
      contributionDays.push(day);
      if (!isFuture) {
        allDays.push(day);
      }
    }

    weeks.push({ contributionDays });
  }

  const totalContributions = allDays.reduce(
    (sum, d) => sum + d.contributionCount,
    0
  );
  const stats = calculateContributionStats(allDays);

  return {
    username: USERNAME,
    name: "Kruti Vijay",
    followers: 48,
    totalContributions,
    totalCommitContributions: Math.round(totalContributions * 0.84),
    totalPullRequestContributions: Math.round(totalContributions * 0.08),
    totalIssueContributions: Math.round(totalContributions * 0.05),
    totalRepositoryContributions: 0,
    ...stats,
    weeks,
    repos: [],
    isPinned: false,
    generatedAt: now.toISOString(),
  };
}

async function main(): Promise<void> {
  const useMock = process.argv.slice(2).includes("--mock");
  const data = useMock
    ? createMockProfile()
    : await fetchGitHubProfile(USERNAME);

  await mkdir(ASSETS_DIR, { recursive: true });

  const outputs: Array<[string, string]> = [
    ["header-dark.svg", renderHeaderSvg("dark")],
    ["header-light.svg", renderHeaderSvg("light")],
    ["contributions-dark.svg", renderContributionsCardSvg(data, "dark")],
    ["contributions-light.svg", renderContributionsCardSvg(data, "light")],
    ["projects-dark.svg", renderProjectsSvg("dark")],
    ["projects-light.svg", renderProjectsSvg("light")],
  ];

  await Promise.all(
    outputs.map(([file, svg]) => writeFile(join(ASSETS_DIR, file), svg, "utf8"))
  );

  const mode = useMock ? "mock data" : `live GitHub API (@${data.username})`;
  console.log(`Generated ${outputs.length} SVGs in assets/ using ${mode}:`);
  for (const [file] of outputs) {
    console.log(`  - assets/${file}`);
  }
}

main().catch((err: unknown) => {
  const message = err instanceof Error ? err.message : String(err);
  console.error(`Error: ${message}`);
  process.exitCode = 1;
});
