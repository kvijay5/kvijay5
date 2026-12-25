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

interface ContributionsTheme {
  name: "dark" | "light";
  bg: string;
  border: string;
  text: string;
  muted: string;
  accent: string;
  pillBg: string;
  pillBorder: string;
  skyTop: string;
  skyMid: string;
  skyBottom: string;
  ridgeBack: string;
  ridgeFront: string;
  cloudFill: string;
  cloudOpacity: number;
  cellStroke: string;
  levels: Record<ContributionLevel, string>;
}

const USERNAME = "kvijay5";
const WIDTH = 900;
const HEIGHT = 230;
const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
const ASSETS_DIR = resolve(SCRIPT_DIR, "..", "assets");

const FONT_MONO = "ui-monospace, SFMono-Regular, Menlo, monospace";
const FONT_SANS =
  "system-ui, -apple-system, 'Segoe UI', Helvetica, Arial, sans-serif";

const MONTH_NAMES = [
  "JAN",
  "FEB",
  "MAR",
  "APR",
  "MAY",
  "JUN",
  "JUL",
  "AUG",
  "SEP",
  "OCT",
  "NOV",
  "DEC",
];

const LEVEL_KEYS: ContributionLevel[] = [
  "NONE",
  "FIRST_QUARTILE",
  "SECOND_QUARTILE",
  "THIRD_QUARTILE",
  "FOURTH_QUARTILE",
];

const THEMES: ContributionsTheme[] = [
  {
    name: "dark",
    bg: "#121017",
    border: "#312b40",
    text: "#f7f0f3",
    muted: "#a69eb5",
    accent: "#df89ab",
    pillBg: "rgba(25,22,34,0.82)",
    pillBorder: "#453959",
    skyTop: "#231f33",
    skyMid: "#3a314c",
    skyBottom: "#121017",
    ridgeBack: "#251f33",
    ridgeFront: "#191622",
    cloudFill: "#f4b8ce",
    cloudOpacity: 0.22,
    cellStroke: "rgba(255,255,255,0.04)",
    levels: {
      NONE: "#211d2b",
      FIRST_QUARTILE: "#4d2b3e",
      SECOND_QUARTILE: "#80415f",
      THIRD_QUARTILE: "#b85d82",
      FOURTH_QUARTILE: "#f4b8ce",
    },
  },
  {
    name: "light",
    bg: "#faf5f7",
    border: "#dfd0d8",
    text: "#241d29",
    muted: "#6d6275",
    accent: "#b85d82",
    pillBg: "rgba(243,234,240,0.86)",
    pillBorder: "#d4bcc8",
    skyTop: "#d6d2ea",
    skyMid: "#f5d8c9",
    skyBottom: "#faf5f7",
    ridgeBack: "#e5d5e1",
    ridgeFront: "#f3eaf0",
    cloudFill: "#ffffff",
    cloudOpacity: 0.85,
    cellStroke: "rgba(36,29,41,0.05)",
    levels: {
      NONE: "#ebe2e8",
      FIRST_QUARTILE: "#f2cedc",
      SECOND_QUARTILE: "#e69bb8",
      THIRD_QUARTILE: "#c4668c",
      FOURTH_QUARTILE: "#7d3454",
    },
  },
];

function escapeXml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

function formatNumber(n: number): string {
  return n.toLocaleString("en-US");
}

function formatShortDate(dateStr: string | null): string {
  if (!dateStr) return "—";
  const [y, m, d] = dateStr.split("-").map(Number);
  return `${MONTH_NAMES[m - 1]} ${d}, ${y}`;
}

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

function renderSkyDefs(theme: ContributionsTheme): string {
  const skyGradId = `sky-${theme.name}`;
  const glowGradId = `glow-${theme.name}`;

  if (theme.name === "dark") {
    return `
    <linearGradient id="${skyGradId}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="${theme.skyTop}"/>
      <stop offset="62%" stop-color="${theme.skyMid}"/>
      <stop offset="100%" stop-color="${theme.skyBottom}"/>
    </linearGradient>
    <radialGradient id="${glowGradId}" cx="0.5" cy="0.5" r="0.5">
      <stop offset="0%" stop-color="#f4b8ce" stop-opacity="0.28"/>
      <stop offset="100%" stop-color="#df89ab" stop-opacity="0"/>
    </radialGradient>`;
  }

  return `
    <linearGradient id="${skyGradId}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="${theme.skyTop}"/>
      <stop offset="65%" stop-color="${theme.skyMid}"/>
      <stop offset="100%" stop-color="${theme.skyBottom}"/>
    </linearGradient>
    <radialGradient id="${glowGradId}" cx="0.5" cy="0.5" r="0.5">
      <stop offset="0%" stop-color="#f4b8ce" stop-opacity="0.45"/>
      <stop offset="100%" stop-color="#f5d8c9" stop-opacity="0"/>
    </radialGradient>`;
}

function renderSkyScene(theme: ContributionsTheme): string {
  const skyGradId = `sky-${theme.name}`;
  const glowGradId = `glow-${theme.name}`;

  if (theme.name === "dark") {
    const stars: Array<[number, number, number, string, string, string]> = [
      [204, 14, 2, "#f4b8ce", "3.8s", "0s"],
      [256, 26, 2, "#f5d8c9", "4.6s", "1.1s"],
      [316, 12, 3, "#f7f0f3", "5.2s", "0.4s"],
      [386, 22, 2, "#f4b8ce", "4.1s", "2.0s"],
      [444, 14, 2, "#f5d8c9", "5.5s", "0.8s"],
      [498, 28, 2, "#f7f0f3", "3.6s", "1.7s"],
      [548, 12, 3, "#f4b8ce", "4.9s", "2.4s"],
      [602, 24, 2, "#f5d8c9", "4.3s", "0.3s"],
      [656, 15, 2, "#f7f0f3", "5.1s", "1.5s"],
      [726, 20, 2, "#f4b8ce", "4.7s", "0.9s"],
      [784, 13, 2, "#f5d8c9", "3.9s", "2.1s"],
      [850, 18, 2, "#f7f0f3", "4.4s", "0.6s"],
    ];

    const starsSvg = stars
      .map(
        ([x, y, s, fill, dur, delay]) =>
          `<rect class="tw" x="${x}" y="${y}" width="${s}" height="${s}" fill="${fill}" style="animation-duration:${dur};animation-delay:${delay}"/>`
      )
      .join("");

    return `
    <rect x="0" y="0" width="${WIDTH}" height="76" fill="url(#${skyGradId})"/>
    <circle cx="468" cy="24" r="48" fill="url(#${glowGradId})"/>
    <!-- Pixel moon -->
    <g transform="translate(460,14)" fill="#f5d8c9" opacity="0.88">
      <rect x="4" y="0" width="8" height="2"/>
      <rect x="2" y="2" width="12" height="10"/>
      <rect x="4" y="12" width="8" height="2"/>
      <rect x="8" y="2" width="6" height="8" fill="${theme.skyTop}" opacity="0.82"/>
    </g>
    ${starsSvg}
    <!-- Pixel cherry blossom clouds -->
    <g class="cloud-a" fill="#f4b8ce" opacity="0.18">
      <rect x="278" y="24" width="28" height="6"/>
      <rect x="268" y="30" width="52" height="6"/>
      <rect x="260" y="36" width="66" height="5"/>
    </g>
    <g class="cloud-b" fill="#f5d8c9" opacity="0.16">
      <rect x="520" y="20" width="22" height="5"/>
      <rect x="510" y="25" width="44" height="6"/>
      <rect x="504" y="31" width="56" height="4"/>
    </g>
    <!-- Layered distant mountain skyline -->
    <path d="M0 70L68 50 124 62 198 40 264 56 332 44 402 60 478 36 544 55 612 43 682 58 756 39 828 56 900 47V76H0Z" fill="${theme.ridgeBack}"/>
    <path d="M0 74L54 62 118 68 182 52 246 66 318 56 386 68 456 50 526 65 596 54 668 67 744 51 816 65 900 58V76H0Z" fill="${theme.ridgeFront}"/>
    <line x1="0" y1="74" x2="${WIDTH}" y2="74" stroke="${theme.border}" stroke-width="0.6" opacity="0.7"/>`;
  }

  return `
    <rect x="0" y="0" width="${WIDTH}" height="76" fill="url(#${skyGradId})"/>
    <circle cx="468" cy="28" r="54" fill="url(#${glowGradId})"/>
    <!-- Pixel pastel sun -->
    <g transform="translate(460,16)" fill="#ffffff" opacity="0.85">
      <rect x="4" y="0" width="8" height="2"/>
      <rect x="2" y="2" width="12" height="10"/>
      <rect x="4" y="12" width="8" height="2"/>
    </g>
    <!-- Pixel clouds -->
    <g class="cloud-a" fill="${theme.cloudFill}" opacity="${theme.cloudOpacity}">
      <rect x="268" y="24" width="32" height="6"/>
      <rect x="256" y="30" width="58" height="6"/>
      <rect x="248" y="36" width="76" height="5"/>
    </g>
    <g class="cloud-b" fill="${theme.cloudFill}" opacity="0.78">
      <rect x="514" y="19" width="26" height="5"/>
      <rect x="504" y="24" width="48" height="6"/>
      <rect x="496" y="30" width="64" height="5"/>
    </g>
    <g class="cloud-c" fill="${theme.cloudFill}" opacity="0.66">
      <rect x="372" y="14" width="20" height="4"/>
      <rect x="364" y="18" width="38" height="5"/>
    </g>
    <!-- Soft horizon ridges -->
    <path d="M0 70Q110 48 228 63T468 47T708 61T900 50V76H0Z" fill="${theme.ridgeBack}" opacity="0.8"/>
    <path d="M0 74Q140 58 290 69T590 59T900 66V76H0Z" fill="${theme.ridgeFront}"/>
    <line x1="0" y1="74" x2="${WIDTH}" y2="74" stroke="${theme.border}" stroke-width="0.6" opacity="0.85"/>`;
}

export function renderContributionsCardSvg(
  data: GitHubProfileData,
  themeName: "dark" | "light"
): string {
  const theme = THEMES.find((t) => t.name === themeName) ?? THEMES[0];
  const padX = 28;

  const cell = 12;
  const gap = 3;
  const pitch = cell + gap;
  const gridX = 62;
  const gridY = 94;

  const clipId = `card-clip-${theme.name}`;
  const titleId = `contrib-${theme.name}-title`;
  const descId = `contrib-${theme.name}-desc`;

  const totalLabel = formatNumber(data.totalContributions);
  const streakLabel = `${data.currentStreak.count}D`;
  const statsText = `${totalLabel} CONTRIBUTIONS · ${streakLabel} STREAK`;
  // Dynamic pill width tuned for monospace 10px with 0.09em tracking.
  const statsPillW = Math.max(210, Math.round(statsText.length * 6.95 + 38));
  const statsPillX = WIDTH - padX - statsPillW;

  // Month labels across the top of the 52-week grid.
  const weeks = data.weeks.slice(-52);
  const monthLabels: string[] = [];
  let lastMonth = -1;
  let lastLabelX = -999;

  weeks.forEach((week, wIdx) => {
    const firstDay = week.contributionDays[0];
    if (!firstDay) return;
    const month = Number(firstDay.date.slice(5, 7)) - 1;
    const x = gridX + wIdx * pitch;

    if (wIdx === 0) {
      const next1 = weeks[1]?.contributionDays[0];
      const next2 = weeks[2]?.contributionDays[0];
      const changesSoon =
        (next1 && Number(next1.date.slice(5, 7)) - 1 !== month) ||
        (next2 && Number(next2.date.slice(5, 7)) - 1 !== month);
      if (!changesSoon) {
        monthLabels.push(`<text class="lbl" x="${x}" y="86">${MONTH_NAMES[month]}</text>`);
        lastLabelX = x;
      }
      lastMonth = month;
      return;
    }

    if (month !== lastMonth && x - lastLabelX >= 36) {
      monthLabels.push(`<text class="lbl" x="${x}" y="86">${MONTH_NAMES[month]}</text>`);
      lastLabelX = x;
    }
    lastMonth = month;
  });

  const dayLabels = [
    { row: 1, label: "M" },
    { row: 3, label: "W" },
    { row: 5, label: "F" },
  ]
    .map(
      ({ row, label }) =>
        `<text class="lbl" x="${gridX - 10}" y="${gridY + row * pitch + 9.5}" text-anchor="end">${label}</text>`
    )
    .join("");

  const cells: string[] = [];
  weeks.forEach((week, wIdx) => {
    const x = gridX + wIdx * pitch;
    for (const day of week.contributionDays) {
      const [yNum, mNum, dNum] = day.date.split("-").map(Number);
      const row = new Date(Date.UTC(yNum, mNum - 1, dNum)).getUTCDay();
      const y = gridY + row * pitch;
      const lvlIdx = Math.max(0, LEVEL_KEYS.indexOf(day.contributionLevel));
      cells.push(
        `<rect class="l${lvlIdx}" x="${x}" y="${y}" width="${cell}" height="${cell}" rx="2.5"><title>${day.date}: ${day.contributionCount}</title></rect>`
      );
    }
  });

  const legendX = WIDTH - padX - (5 * 14 + 34);
  const legendRects = [0, 1, 2, 3, 4]
    .map(
      (i) =>
        `<rect class="l${i}" x="${legendX + i * 14}" y="206" width="11" height="11" rx="2.5"/>`
    )
    .join("");

  const peakMeta = data.maxDailyDate
    ? `${formatNumber(data.activeDays)} ACTIVE DAYS · PEAK ${formatNumber(data.maxDailyContributions)} ON ${formatShortDate(data.maxDailyDate)}`
    : `${formatNumber(data.activeDays)} ACTIVE DAYS`;

  const levelStyles =
    `.l0,.l1,.l2,.l3,.l4{stroke:${theme.cellStroke};stroke-width:0.6}` +
    LEVEL_KEYS.map((key, i) => `.l${i}{fill:${theme.levels[key]}}`).join("");

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}" role="img" aria-labelledby="${titleId} ${descId}">
  <title id="${titleId}">${escapeXml(`${data.username} Activity Log (${theme.name})`)}</title>
  <desc id="${descId}">${escapeXml(`${statsText} across the last 52 weeks.`)}</desc>
  <style>
    .mono{font-family:${FONT_MONO}}
    .sans{font-family:${FONT_SANS}}
    .lbl{font-family:${FONT_MONO};font-size:9px;fill:${theme.muted};letter-spacing:0.06em}
    ${levelStyles}
    @keyframes driftA{from{transform:translateX(-16px)}to{transform:translateX(20px)}}
    @keyframes driftB{from{transform:translateX(14px)}to{transform:translateX(-22px)}}
    @keyframes driftC{from{transform:translateX(-10px)}to{transform:translateX(16px)}}
    @keyframes twinkle{0%,100%{opacity:0.25}50%{opacity:0.95}}
    .cloud-a{animation:driftA 28s ease-in-out infinite alternate}
    .cloud-b{animation:driftB 34s ease-in-out infinite alternate}
    .cloud-c{animation:driftC 24s ease-in-out infinite alternate}
    .tw{animation:twinkle 4.5s ease-in-out infinite}
    @media (prefers-reduced-motion: reduce){.cloud-a,.cloud-b,.cloud-c,.tw{animation:none}}
  </style>
  <defs>
    <clipPath id="${clipId}">
      <rect x="0.5" y="0.5" width="${WIDTH - 1}" height="${HEIGHT - 1}" rx="14"/>
    </clipPath>${renderSkyDefs(theme)}
  </defs>

  <g clip-path="url(#${clipId})">
    <rect x="0" y="0" width="${WIDTH}" height="${HEIGHT}" fill="${theme.bg}"/>
    ${renderSkyScene(theme)}

    <!-- Top-left label -->
    <text class="mono" x="${padX}" y="31" fill="${theme.text}" font-size="13" font-weight="700" letter-spacing="0.14em">ACTIVITY LOG</text>
    <text class="sans" x="${padX}" y="47" fill="${theme.muted}" font-size="9.5" font-weight="500" letter-spacing="0.11em">52 WEEKS · 364 DAYS · SUN–SAT</text>

    <!-- Top-right live stats pill -->
    <g transform="translate(${statsPillX}, 19)">
      <rect x="0.5" y="0.5" width="${statsPillW - 1}" height="25" rx="12.5" fill="${theme.pillBg}" stroke="${theme.pillBorder}" stroke-width="0.9"/>
      <circle cx="13" cy="13" r="2.8" fill="${theme.accent}"/>
      <text class="mono" x="23" y="16.5" fill="${theme.text}" font-size="10" font-weight="600" letter-spacing="0.08em">${escapeXml(statsText)}</text>
    </g>

    <!-- Month & day labels -->
    ${monthLabels.join("")}
    ${dayLabels}

    <!-- 52x7 heatmap grid -->
    <g>${cells.join("")}</g>

    <!-- Footer metadata & legend -->
    <text class="lbl" x="${padX}" y="215">${escapeXml(peakMeta)}</text>
    <text class="lbl" x="${legendX - 8}" y="215" text-anchor="end">LESS</text>
    ${legendRects}
    <text class="lbl" x="${legendX + 5 * 14 + 4}" y="215">MORE</text>
  </g>

  <!-- Crisp outer border -->
  <rect x="0.5" y="0.5" width="${WIDTH - 1}" height="${HEIGHT - 1}" rx="14" fill="none" stroke="${theme.border}" stroke-width="1"/>
</svg>
`;
}

async function main(): Promise<void> {
  const useMock = process.argv.slice(2).includes("--mock");
  const data = useMock
    ? createMockProfile()
    : await fetchGitHubProfile(USERNAME);

  await mkdir(ASSETS_DIR, { recursive: true });

  await Promise.all(
    THEMES.map((theme) =>
      writeFile(
        join(ASSETS_DIR, `contributions-${theme.name}.svg`),
        renderContributionsCardSvg(data, theme.name),
        "utf8"
      )
    )
  );

  const mode = useMock ? "mock data" : `live GitHub API (@${data.username})`;
  console.log(`Generated contributions SVGs in assets/ using ${mode}:`);
  for (const theme of THEMES) {
    console.log(`  - assets/contributions-${theme.name}.svg`);
  }
}

const isEntrypoint =
  process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isEntrypoint) {
  main().catch((err: unknown) => {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`Error: ${message}`);
    process.exitCode = 1;
  });
}
