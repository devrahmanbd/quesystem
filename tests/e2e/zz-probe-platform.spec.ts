import { test } from "@playwright/test";

test("probe products dropdown dom", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(3500);
  await page.getByRole("button", { name: "Products" }).click();
  await page.waitForTimeout(600);
  const out = await page.evaluate(() => {
    const header = document.querySelector("header");
    const links = Array.from(header?.querySelectorAll("a") ?? []).filter((a) => a.getBoundingClientRect().height > 0).map((a) => `${(a.textContent ?? "").trim().slice(0, 24)} -> ${a.getAttribute("href")} parent=${(a.closest("div")?.className as string)?.slice(0, 45)}`);
    return links;
  });
  console.log(out.join("\n"));
});
