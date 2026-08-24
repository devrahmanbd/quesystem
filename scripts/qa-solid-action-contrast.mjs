import { chromium } from "@playwright/test";

const routes = [
  "/",
  "/features",
  "/why-que",
  "/pricing",
  "/solutions",
  "/solutions/clinics-medspas",
  "/solutions/studios-salons",
  "/solutions/multi-location-teams",
  "/platform/booking-engine",
  "/platform/payments",
  "/platform/integrations",
  "/platform/analytics",
  "/resources",
  "/security",
  "/contact",
  "/blog",
  "/docs",
  "/documentation",
  "/legal/privacy",
  "/legal/terms",
  "/refund-policy",
];
const baseUrl = process.env.BASE_URL ?? "http://localhost:4321";
const failures = [];

for (const viewport of [
  { name: "mobile", width: 375, height: 812 },
  { name: "desktop", width: 1440, height: 900 },
]) {
  for (const route of routes) {
    const browser = await chromium.launch({ headless: true });
    const page = await browser.newPage({ viewport });
    await page.addInitScript(() =>
      localStorage.setItem(
        "que_cookie_consent_v1",
        JSON.stringify({ necessary: true, analytics: false, marketing: false }),
      ),
    );
    await page.goto(`${baseUrl}${route}`, { waitUntil: "networkidle" });
    const findings = await page.evaluate(() => {
      const parse = (value) => {
        const channels = value.match(/[\d.]+/g)?.map(Number);
        return channels && channels.length >= 3
          ? { r: channels[0], g: channels[1], b: channels[2], a: channels[3] ?? 1 }
          : null;
      };
      const linear = (channel) => {
        const value = channel / 255;
        return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
      };
      const contrast = (foreground, background) => {
        const luminance = (color) =>
          0.2126 * linear(color.r) + 0.7152 * linear(color.g) + 0.0722 * linear(color.b);
        const [light, dark] = [luminance(foreground), luminance(background)].sort((a, b) => b - a);
        return (light + 0.05) / (dark + 0.05);
      };
      return Array.from(
        document.querySelectorAll("a, button, input[type='submit'], input[type='button']"),
      )
        .filter((element) => {
          const rect = element.getBoundingClientRect();
          return (
            rect.width > 0 && rect.height > 0 && getComputedStyle(element).visibility !== "hidden"
          );
        })
        .flatMap((element) => {
          const style = getComputedStyle(element);
          const foreground = parse(style.color);
          const background = parse(style.backgroundColor);
          const label = (element.getAttribute("aria-label") || element.textContent || "")
            .replace(/\s+/g, " ")
            .trim();
          if (!foreground || !background || background.a < 0.99 || !label) return [];
          const ratio = contrast(foreground, background);
          return ratio < 4.5
            ? [
                {
                  label: label.slice(0, 96),
                  selector:
                    element.className?.toString().slice(0, 160) || element.tagName.toLowerCase(),
                  color: style.color,
                  background: style.backgroundColor,
                  contrast: Number(ratio.toFixed(2)),
                },
              ]
            : [];
        });
    });
    failures.push(...findings.map((finding) => ({ viewport: viewport.name, route, ...finding })));
    await page.close();
    await browser.close();
  }
}
if (failures.length) {
  console.error(JSON.stringify(failures, null, 2));
  process.exitCode = 1;
} else {
  console.log("Solid-surface public control contrast: pass");
}
