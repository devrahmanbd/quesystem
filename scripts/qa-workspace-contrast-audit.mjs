import fs from "node:fs/promises";

const stylesheetPath = "src/styles.css";
const outputPath = process.env.OUTPUT_PATH ?? "/tmp/que-workspace-contrast-audit.json";
const stylesheet = await fs.readFile(stylesheetPath, "utf8");

const workspaceBlock = stylesheet.match(/\.que-workspace\s*\{([\s\S]*?)\n\}/)?.[1] ?? "";
const tokenEntries = [...workspaceBlock.matchAll(/--(ws-[\w-]+):\s*(#[0-9a-fA-F]{6})\s*;/g)].map(
  ([, token, color]) => [token, color],
);
const tokens = Object.fromEntries(tokenEntries);

const hexToRgb = (hex) => {
  const value = hex.replace("#", "");
  return [0, 2, 4].map((offset) => Number.parseInt(value.slice(offset, offset + 2), 16));
};
const linear = (channel) => {
  const value = channel / 255;
  return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
};
const luminance = (hex) => {
  const [red, green, blue] = hexToRgb(hex).map(linear);
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
};
const ratio = (foreground, background) => {
  const [lighter, darker] = [luminance(foreground), luminance(background)].sort((a, b) => b - a);
  return (lighter + 0.05) / (darker + 0.05);
};
const classification = (value) => ({
  ratio: Number(value.toFixed(2)),
  aaNormal: value >= 4.5,
  aaaNormal: value >= 7,
  aaLarge: value >= 3,
});

const surfaces = ["ws-canvas", "ws-surface", "ws-surface-muted", "ws-surface-raised"];
const foregrounds = [
  "ws-ink",
  "ws-muted",
  "ws-subtle",
  "ws-action",
  "ws-action-strong",
  "ws-live",
  "ws-violet",
  "ws-coral",
  "ws-success",
  "ws-warning",
  "ws-danger",
];
const pairs = [];
for (const foreground of foregrounds) {
  for (const surface of surfaces) {
    if (!tokens[foreground] || !tokens[surface]) continue;
    pairs.push({
      foreground,
      foregroundColor: tokens[foreground],
      background: surface,
      backgroundColor: tokens[surface],
      ...classification(ratio(tokens[foreground], tokens[surface])),
    });
  }
}

const placeholderRule =
  stylesheet.match(/\.workspace-booking-search input::placeholder\s*\{([\s\S]*?)\}/)?.[1] ?? "";
const report = {
  generatedAt: new Date().toISOString(),
  stylesheetPath,
  tokens,
  pairs,
  placeholders: {
    bookingSearch: {
      selector: ".workspace-booking-search input::placeholder",
      declaration: placeholderRule.trim(),
      foreground: tokens["ws-muted"],
      assumedBackground: tokens["ws-surface"],
      ...classification(ratio(tokens["ws-muted"], tokens["ws-surface"])),
    },
  },
  findings: pairs.filter((pair) => !pair.aaNormal),
  notes: [
    "Text pairs are evaluated as normal-size text at the WCAG 2 contrast thresholds: AA 4.5:1 and AAA 7:1.",
    "Status-token combinations that fail normal-text contrast must remain non-text decoration or receive an ink/muted label alongside them.",
    "This source audit complements, rather than replaces, an authenticated browser run with real computed backgrounds.",
  ],
};

await fs.writeFile(outputPath, `${JSON.stringify(report, null, 2)}\n`);
console.log(
  JSON.stringify(
    { outputPath, pairs: pairs.length, failingNormalTextPairs: report.findings.length },
    null,
    2,
  ),
);
process.exitCode = 0;
