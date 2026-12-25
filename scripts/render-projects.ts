import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

interface ProjectItem {
  index: string;
  tag: string;
  title: string;
  descriptionLines: [string, string];
  stack: Array<{ label: string; accent?: boolean }>;
}

interface ProjectsTheme {
  name: "dark" | "light";
  bg: string;
  border: string;
  divider: string;
  text: string;
  muted: string;
  accent: string;
  tagBg: string;
  tagBorder: string;
  pillBg: string;
  pillBorder: string;
  accentPillBg: string;
  accentPillBorder: string;
  accentPillText: string;
}

const WIDTH = 900;
const HEIGHT = 210;
const CARD_GAP = 15;
const CARD_WIDTH = (WIDTH - CARD_GAP * 2) / 3; // 290
const CARD_PAD_X = 22;
const INNER_WIDTH = CARD_WIDTH - CARD_PAD_X * 2; // 246

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
const ASSETS_DIR = resolve(SCRIPT_DIR, "..", "assets");

const FONT_MONO = "ui-monospace, SFMono-Regular, Menlo, monospace";
const FONT_SANS =
  "system-ui, -apple-system, 'Segoe UI', Helvetica, Arial, sans-serif";

const PROJECTS: ProjectItem[] = [
  {
    index: "01",
    tag: "SYSTEMS",
    title: "FlowGate",
    descriptionLines: [
      "Multi-tenant DAG approval",
      "workflows · 396 tests",
    ],
    stack: [
      { label: "NestJS" },
      { label: "Next.js" },
      { label: "Postgres" },
      { label: "Redis" },
      { label: "BullMQ" },
      { label: "396 tests", accent: true },
    ],
  },
  {
    index: "02",
    tag: "SAAS",
    title: "Fullcut",
    descriptionLines: [
      "Zero-commission creator",
      "sponsorship OS",
    ],
    stack: [
      { label: "Next.js 16" },
      { label: "Prisma" },
      { label: "Supabase" },
      { label: "Gemini API" },
    ],
  },
  {
    index: "03",
    tag: "DEVTOOL",
    title: "Pagedot",
    descriptionLines: [
      "Zero-login live webpage visual",
      "feedback & bug pinning",
    ],
    stack: [
      { label: "Shadow DOM" },
      { label: "Next.js" },
      { label: "Supabase" },
    ],
  },
];

const THEMES: ProjectsTheme[] = [
  {
    name: "dark",
    bg: "#121017",
    border: "#312b40",
    divider: "#262133",
    text: "#f7f0f3",
    muted: "#a69eb5",
    accent: "#df89ab",
    tagBg: "#191622",
    tagBorder: "#3d334d",
    pillBg: "#191622",
    pillBorder: "#312b40",
    accentPillBg: "#2c1d2b",
    accentPillBorder: "#80415f",
    accentPillText: "#f4b8ce",
  },
  {
    name: "light",
    bg: "#faf5f7",
    border: "#dfd0d8",
    divider: "#e7dbe2",
    text: "#241d29",
    muted: "#6d6275",
    accent: "#b85d82",
    tagBg: "#f3eaf0",
    tagBorder: "#dcc6d1",
    pillBg: "#f3eaf0",
    pillBorder: "#dfd0d8",
    accentPillBg: "#f2cedc",
    accentPillBorder: "#c4668c",
    accentPillText: "#7d3454",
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

function estimatePillWidth(label: string, fontSize = 9.5, padX = 8): number {
  // Generous advance estimate for monospace fallback safety on GitHub's proxy.
  const charAdvance = fontSize * 0.64;
  return Math.ceil(label.length * charAdvance + padX * 2);
}

function renderWrappedPills(
  pills: ProjectItem["stack"],
  theme: ProjectsTheme,
  startX: number,
  startY: number,
  maxWidth: number
): string {
  const pillH = 20;
  const gapX = 6;
  const gapY = 6;

  let cursorX = 0;
  let row = 0;
  const parts: string[] = [];

  for (const pill of pills) {
    const w = estimatePillWidth(pill.label, 9.5, 8);
    if (cursorX > 0 && cursorX + w > maxWidth) {
      row += 1;
      cursorX = 0;
    }

    const x = startX + cursorX;
    const y = startY + row * (pillH + gapY);
    const fill = pill.accent ? theme.accentPillBg : theme.pillBg;
    const stroke = pill.accent ? theme.accentPillBorder : theme.pillBorder;
    const textFill = pill.accent ? theme.accentPillText : theme.muted;

    parts.push(
      `<g transform="translate(${x}, ${y})">` +
        `<rect x="0.5" y="0.5" width="${w - 1}" height="${pillH - 1}" rx="6" fill="${fill}" stroke="${stroke}" stroke-width="0.9"/>` +
        `<text class="mono" x="${w / 2}" y="13.5" text-anchor="middle" fill="${textFill}" font-size="9.5" font-weight="${pill.accent ? 600 : 500}">${escapeXml(pill.label)}</text>` +
        `</g>`
    );

    cursorX += w + gapX;
  }

  return parts.join("\n      ");
}

function renderCard(
  project: ProjectItem,
  idx: number,
  theme: ProjectsTheme
): string {
  const x = idx * (CARD_WIDTH + CARD_GAP);
  const tagWidth = Math.ceil(project.tag.length * 7.1 + 26);

  return `
  <g transform="translate(${x}, 0)">
    <rect x="0.5" y="0.5" width="${CARD_WIDTH - 1}" height="${HEIGHT - 1}" rx="14" fill="${theme.bg}" stroke="${theme.border}" stroke-width="1"/>
    <!-- Subtle top editorial accent hairline -->
    <line x1="${CARD_PAD_X}" y1="0.75" x2="${CARD_PAD_X + 34}" y2="0.75" stroke="${theme.accent}" stroke-width="1.5" stroke-linecap="round" opacity="0.85"/>

    <!-- Top tag pill & index -->
    <g transform="translate(${CARD_PAD_X}, 20)">
      <rect x="0.5" y="0.5" width="${tagWidth - 1}" height="19" rx="9.5" fill="${theme.tagBg}" stroke="${theme.tagBorder}" stroke-width="0.9"/>
      <circle cx="11" cy="10" r="2.4" fill="${theme.accent}"/>
      <text class="mono" x="19" y="13" fill="${theme.accent}" font-size="8.8" font-weight="600" letter-spacing="0.1em">${escapeXml(project.tag)}</text>
    </g>
    <text class="mono" x="${CARD_WIDTH - CARD_PAD_X}" y="33" text-anchor="end" fill="${theme.muted}" font-size="9.5" font-weight="500" opacity="0.75">${escapeXml(project.index)}</text>

    <!-- Project title -->
    <text class="sans" x="${CARD_PAD_X}" y="70" fill="${theme.text}" font-size="20" font-weight="700" letter-spacing="-0.01em">${escapeXml(project.title)}</text>

    <!-- 2-line description -->
    <text class="sans" x="${CARD_PAD_X}" y="94" fill="${theme.muted}" font-size="12" font-weight="400">${escapeXml(project.descriptionLines[0])}</text>
    <text class="sans" x="${CARD_PAD_X}" y="112" fill="${theme.muted}" font-size="12" font-weight="400">${escapeXml(project.descriptionLines[1])}</text>

    <!-- Hairline divider -->
    <line x1="${CARD_PAD_X}" y1="130" x2="${CARD_WIDTH - CARD_PAD_X}" y2="130" stroke="${theme.divider}" stroke-width="1"/>

    <!-- Bottom stack pills -->
    ${renderWrappedPills(project.stack, theme, CARD_PAD_X, 144, INNER_WIDTH)}
  </g>`;
}

export function renderProjectsSvg(themeName: "dark" | "light"): string {
  const theme = THEMES.find((t) => t.name === themeName) ?? THEMES[0];
  const titleId = `projects-${theme.name}-title`;
  const descId = `projects-${theme.name}-desc`;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}" role="img" aria-labelledby="${titleId} ${descId}">
  <title id="${titleId}">Flagship Projects (${theme.name})</title>
  <desc id="${descId}">FlowGate, Fullcut, and Pagedot — systems, SaaS, and developer tools built by Kruti Vijay.</desc>
  <style>
    .mono { font-family: ${FONT_MONO}; }
    .sans { font-family: ${FONT_SANS}; }
  </style>
${PROJECTS.map((project, idx) => renderCard(project, idx, theme)).join("")}
</svg>
`;
}

async function main(): Promise<void> {
  await mkdir(ASSETS_DIR, { recursive: true });

  await Promise.all(
    THEMES.map((theme) =>
      writeFile(
        join(ASSETS_DIR, `projects-${theme.name}.svg`),
        renderProjectsSvg(theme.name),
        "utf8"
      )
    )
  );

  console.log("Generated project bento SVGs in assets/:");
  for (const theme of THEMES) {
    console.log(`  - assets/projects-${theme.name}.svg`);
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
