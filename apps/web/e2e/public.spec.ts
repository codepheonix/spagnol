import { expect, test } from "@playwright/test";

test.use({ storageState: { cookies: [], origins: [] } });

test("the sign-in page loads cleanly", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  const r = await page.goto("/login");
  expect(r?.status()).toBe(200);
  await expect(page.locator("#email")).toBeVisible();
  await expect(page.locator("#password")).toBeVisible();
  expect(errors).toEqual([]);
});

test("signed out, private pages send you to sign-in and the API refuses", async ({ page, request }) => {
  for (const path of ["/connections", "/brain", "/settings"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/login/);
  }
  expect((await request.get("/api/brands/anything/brightbean")).status()).toBe(401);
  expect((await request.post("/api/brands/anything/brightbean/connect", { headers: { origin: "https://evil.example" } })).status()).toBe(403);
});

test("a made-up BrightBean return link connects nothing", async ({ page }) => {
  await page.goto("/api/brightbean/callback?state=made-up&code=x");
  await expect(page).toHaveURL(/brightbean=error|\/login/);
});
