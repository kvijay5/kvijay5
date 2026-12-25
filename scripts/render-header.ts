import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

interface HeaderTheme {
  name: "dark" | "light";
  bg: string;
  surface: string;
  border: string;
  pillBorder: string;
  text: string;
  muted: string;
  accent: string;
}

const WIDTH = 900;
const HEIGHT = 96;
const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
const ASSETS_DIR = resolve(SCRIPT_DIR, "..", "assets");

const FONT_MONO = "ui-monospace, SFMono-Regular, Menlo, monospace";
const FONT_SANS = "system-ui, -apple-system, 'Segoe UI', Helvetica, Arial, sans-serif";

const TITLE = "KRUTI VIJAY";
const SUBTITLE = "FULL-STACK ENGINEER · AI & SAAS SYSTEMS";
const STATUS_TEXT = "SHIPPING FLOWGATE, FULLCUT & PAGEDOT";

const THEMES: HeaderTheme[] = [
  {
    name: "dark",
    bg: "#121017",
    surface: "#191622",
    border: "#312b40",
    pillBorder: "#3f3652",
    text: "#f7f0f3",
    muted: "#a69eb5",
    accent: "#df89ab",
  },
  {
    name: "light",
    bg: "#faf5f7",
    surface: "#f3eaf0",
    border: "#dfd0d8",
    pillBorder: "#d3bfca",
    text: "#241d29",
    muted: "#6d6275",
    accent: "#b85d82",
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

export function renderHeaderSvg(themeName: "dark" | "light"): string {
  const theme = THEMES.find((t) => t.name === themeName) ?? THEMES[0];
  const padX = 28;
  const markSize = 24;
  const markX = WIDTH - padX - markSize;
  const markY = (HEIGHT - markSize) / 2;

  const pillHeight = 28;
  const pillWidth = 290;
  const pillX = markX - 18 - pillWidth;
  const pillY = (HEIGHT - pillHeight) / 2;

  const titleId = `header-${theme.name}-title`;
  const descId = `header-${theme.name}-desc`;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}" role="img" aria-labelledby="${titleId} ${descId}">
  <title id="${titleId}">${escapeXml(`${TITLE} — ${SUBTITLE}`)}</title>
  <desc id="${descId}">${escapeXml(`Editorial header banner (${theme.name} theme): ● ${STATUS_TEXT}`)}</desc>
  <style>
    .mono { font-family: ${FONT_MONO}; }
    .sans { font-family: ${FONT_SANS}; }
  </style>

  <!-- Canvas -->
  <rect x="0.5" y="0.5" width="${WIDTH - 1}" height="${HEIGHT - 1}" rx="10" fill="${theme.bg}" stroke="${theme.border}" stroke-width="1"/>

  <!-- Subtle bottom editorial hairline accent -->
  <line x1="${padX}" y1="${HEIGHT - 1}" x2="${padX + 52}" y2="${HEIGHT - 1}" stroke="${theme.accent}" stroke-width="1.5" stroke-linecap="round" opacity="0.85"/>

  <!-- Left: Title & subtitle -->
  <text class="mono" x="${padX}" y="44" fill="${theme.text}" font-size="24" font-weight="700" letter-spacing="0.14em">${escapeXml(TITLE)}</text>
  <text class="sans" x="${padX}" y="66" fill="${theme.muted}" font-size="11" font-weight="500" letter-spacing="0.14em">${escapeXml(SUBTITLE)}</text>

  <!-- Right: Status pill -->
  <g transform="translate(${pillX}, ${pillY})">
    <rect x="0.5" y="0.5" width="${pillWidth - 1}" height="${pillHeight - 1}" rx="${pillHeight / 2}" fill="${theme.surface}" stroke="${theme.pillBorder}" stroke-width="1"/>
    <circle cx="15" cy="${pillHeight / 2}" r="3" fill="${theme.accent}"/>
    <circle cx="15" cy="${pillHeight / 2}" r="5.5" fill="${theme.accent}" opacity="0.2"/>
    <text class="mono" x="26" y="17.5" fill="${theme.muted}" font-size="10" font-weight="500" letter-spacing="0.09em">${escapeXml(STATUS_TEXT)}</text>
  </g>

  <!-- Right: Decorative geometric mark -->
  <g transform="translate(${markX}, ${markY})" fill="none">
    <rect x="3" y="3" width="18" height="18" rx="1.5" stroke="${theme.border}" stroke-width="1.1"/>
    <rect x="6" y="6" width="12" height="12" stroke="${theme.accent}" stroke-width="1.15" transform="rotate(45 12 12)"/>
    <circle cx="12" cy="12" r="2" fill="${theme.accent}"/>
  </g>
</svg>
`;
}

async function main(): Promise<void> {
  await mkdir(ASSETS_DIR, { recursive: true });

  await Promise.all(
    THEMES.map((theme) => {
      const file = join(ASSETS_DIR, `header-${theme.name}.svg`);
      return writeFile(file, renderHeaderSvg(theme.name), "utf8");
    })
  );

  console.log("Generated header SVGs in assets/:");
  for (const theme of THEMES) {
    console.log(`  - assets/header-${theme.name}.svg`);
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
