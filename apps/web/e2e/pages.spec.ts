import { expect, test, type Page } from "@playwright/test";

/** Every main page opens signed in, shows its heading, throws no script errors and never scrolls sideways. */
const PAGES = ["/", "/organizations", "/accounts", "/connections", "/ai", "/brain", "/tiktok", "/posts", "/media", "/calendar", "/inbox", "/ads", "/analytics", "/automations", "/activity", "/architecture", "/security", "/health", "/integrations", "/settings", "/account/security"];

async function watch(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${String(e).slice(0, 200)}`));
  page.on("console", (m) => {
    if (m.type() === "error" && !/Failed to load resource|favicon/i.test(m.text())) errors.push(`console: ${m.text().slice(0, 200)}`);
  });
  return errors;
}

for (const path of PAGES) {
  test(`opens ${path}`, async ({ page }) => {
    const errors = await watch(page);
    const r = await page.goto(path);
    expect(r?.status() ?? 0, `HTTP status of ${path}`).toBeLessThan(400);
    await expect(page).not.toHaveURL(/\/login/);
    await expect(page.locator("h1").first()).toBeVisible();
    await page.waitForLoadState("networkidle").catch(() => undefined);
    const sideways = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(sideways, `${path} scrolls sideways by ${sideways}px`).toBeLessThanOrEqual(1);
    expect(errors, `script errors on ${path}`).toEqual([]);
  });
}
