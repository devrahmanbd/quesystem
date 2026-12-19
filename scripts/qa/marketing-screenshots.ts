/**
 * Marketing screenshot + SSR head audit (round 3 / SEO).
 *
 * Runs against the disposable loopback stack only (same fail-closed
 * identity checks as marketing-capture.ts). Captures core marketing
 * pages at 1440 and 390, checks horizontal overflow, H1 count and
 * signup CTA targets in the rendered page, and audits the raw SSR
 * HTML head (title, description, canonical, robots, Open Graph,
 * Twitter, JSON-LD types) plus sitemap.xml / robots.txt / llms.txt.
 *
 * Usage: bun scripts/qa/marketing-screenshots.ts [out-dir]
 * Default out dir: tests/.artifacts/marketing-screenshots
 */
import * as fs from "node:fs";
import { createHash } from "node:crypto";
import * as path from "node:path";
import { chromium } from "playwright-core";
import { ensureDisposableStack } from "./phase01/disposable";
import { assertDisposableIdentity, isLoopbackHost, probeDisposableDatabase } from "./phase01/env";

const ARTIFACTS_ROOT = path.resolve(process.cwd(), "tests/.artifacts");
const OUT = path.resolve(
  process.argv[2] ||
    process.env.QUE_SCREENSHOT_OUT ||
    path.join(ARTIFACTS_ROOT, "marketing-screenshots"),
);
if (!OUT.startsWith(ARTIFACTS_ROOT + path.sep)) {
  throw new Error(`Screenshot output must be under ${ARTIFACTS_ROOT}`);
}
const PAGES: Array<[string, string]> = [
  ["home", "/"],
  ["features", "/features"],
  ["why-que", "/why-que"],
  ["pricing", "/pricing"],
  ["about", "/about"],
  ["contact", "/contact"],
  ["resources", "/resources"],
  ["landing", "/landing"],
];

function log(msg: string) {
  console.log(`[shots] ${msg}`);
}

function chromiumExecutable(): string {
  if (process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE) return process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE;
  const browsersJson = path.join(process.cwd(), "node_modules", "playwright-core", "browsers.json");
  const parsed = JSON.parse(fs.readFileSync(browsersJson, "utf8")) as {
    browsers: Array<{ name: string; revision: string }>;
  };
  const rev = parsed.browsers.find((b) => b.name === "chromium")?.revision;
  const base = path.join(process.env.HOME || "/root", ".cache", "ms-playwright", `chromium-${rev}`);
  const candidate = ["chrome-linux64/chrome", "chrome-linux/chrome"]
    .map((rel) => path.join(base, rel))
    .find((p) => fs.existsSync(p));
  if (!candidate)
    throw new Error(`Chromium for playwright revision ${rev} not found under ${base}`);
  return candidate;
}

function headAudit(html: string) {
  const pick = (re: RegExp) => html.match(re)?.[1] ?? null;
  const all = (re: RegExp) => [...html.matchAll(re)].map((m) => m[1]);
  const jsonLdTypes: string[] = [];
  for (const block of all(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)) {
    try {
      const data = JSON.parse(block) as { "@type"?: string | string[] };
      const t = data["@type"];
      if (Array.isArray(t)) jsonLdTypes.push(...t);
      else if (t) jsonLdTypes.push(t);
    } catch {
      jsonLdTypes.push("UNPARSEABLE");
    }
  }
  return {
    title: pick(/<title>([^<]*)<\/title>/),
    titleCount: all(/<title>/g).length,
    description: pick(/<meta[^>]*name="description"[^>]*content="([^"]*)"/),
    canonical:
      pick(/<link[^>]*rel="canonical"[^>]*href="([^"]*)"/) ??
      pick(/<link[^>]*href="([^"]*)"[^>]*rel="canonical"/),
    canonicalCount: all(/rel="canonical"/g).length,
    robots: pick(/<meta[^>]*name="robots"[^>]*content="([^"]*)"/),
    ogTitle: pick(/<meta[^>]*property="og:title"[^>]*content="([^"]*)"/),
    ogImage: pick(/<meta[^>]*property="og:image"[^>]*content="([^"]*)"/),
    ogUrl: pick(/<meta[^>]*property="og:url"[^>]*content="([^"]*)"/),
    twitterCard: pick(/<meta[^>]*name="twitter:card"[^>]*content="([^"]*)"/),
    jsonLdTypes,
  };
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const stack = await ensureDisposableStack({ log, keepStack: true, needApp: true });
  const env = stack.env;
  assertDisposableIdentity(env);
  await probeDisposableDatabase(env);
  if (!isLoopbackHost(new URL(env.baseUrl).hostname)) {
    throw new Error(`Refusing non-loopback target: ${env.baseUrl}`);
  }
  log(`disposable app ${env.baseUrl}`);

  const report: Record<string, unknown> = { baseUrl: env.baseUrl, pages: {} };
  const browser = await chromium.launch({ executablePath: chromiumExecutable() });
  try {
    for (const [name, route] of PAGES) {
      const pageReport: Record<string, unknown> = {};
      // Raw SSR head audit (no JS execution).
      const res = await fetch(`${env.baseUrl}${route}`);
      const html = await res.text();
      pageReport.status = res.status;
      pageReport.head = headAudit(html);

      for (const width of [1440, 390]) {
        const context = await browser.newContext({
          viewport: { width, height: width === 1440 ? 1000 : 844 },
          deviceScaleFactor: 1,
        });
        const page = await context.newPage();
        await page.addInitScript(() => {
          try {
            localStorage.setItem(
              "que_cookie_consent_v1",
              JSON.stringify({
                necessary: true,
                analytics: false,
                marketing: false,
                ts: Date.now(),
              }),
            );
          } catch {
            /* consent preset is best-effort in captures */
          }
        });
        await page.goto(`${env.baseUrl}${route}`, { waitUntil: "domcontentloaded" });
        await page.waitForLoadState("networkidle", { timeout: 30_000 }).catch(() => {});
        await page.waitForTimeout(1800);
        const metrics = await page.evaluate(() => ({
          overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
          h1: document.querySelectorAll("h1").length,
          signupHrefs: [...document.querySelectorAll('a[href*="mode=signup"]')].map((a) =>
            a.getAttribute("href"),
          ),
          imagesWithoutAlt: [...document.querySelectorAll("img")].filter(
            (img) => !img.getAttribute("alt"),
          ).length,
        }));
        pageReport[`w${width}`] = metrics;
        await page.screenshot({ path: path.join(OUT, `round3-${name}-${width}.png`) });
        if (name === "home" && width === 1440) {
          // Scroll through so lazy images load before the full-page shot.
          await page.evaluate(async () => {
            for (let y = 0; y < document.body.scrollHeight; y += 600) {
              window.scrollTo(0, y);
              await new Promise((r) => setTimeout(r, 120));
            }
            window.scrollTo(0, 0);
          });
          await page.waitForTimeout(1200);
          await page.screenshot({
            path: path.join(OUT, "round3-home-1440-full.png"),
            fullPage: true,
          });
        }
        await context.close();
      }
      (report.pages as Record<string, unknown>)[name] = pageReport;
      log(`${name}: status ${pageReport.status}`);
    }

    for (const file of ["sitemap.xml", "robots.txt", "llms.txt", "rss.xml"]) {
      const res = await fetch(`${env.baseUrl}/${file}`);
      const text = await res.text();
      // Audit fetched bodies in memory only; never persist network data.
      report[file] = {
        status: res.status,
        bytes: text.length,
        sha256: createHash("sha256").update(text).digest("hex"),
      };
      log(`${file}: ${res.status}, ${text.length} bytes`);
    }
  } finally {
    await browser.close();
    await stack.cleanup();
  }
  fs.writeFileSync(path.join(OUT, "round3-head-audit.json"), JSON.stringify(report, null, 2));
  log(`done; screenshots + round3-head-audit.json in ${OUT}`);
}

main().catch((err) => {
  console.error(`[shots] FAILED: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
