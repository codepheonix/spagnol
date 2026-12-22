import { expect, test } from "@playwright/test";
import { live } from "./accounts";
import { watchErrors as watch } from "./errors";

test("Viral Intelligence says what each platform allows and refuses to analyse a link", async ({ page }, info) => {
  const errors = watch(page);
  await page.goto("/viral");
  await expect(page.getByRole("heading", { name: /Viral Intelligence/ })).toBeVisible();
  await expect(page.getByText("official trending list for business accounts")).toBeVisible();
  if (!live) {
    const id = `73123456789012${info.project.name.length}${Date.now().toString().slice(-5)}`;
    await page.getByLabel("Link to a TikTok").fill(`https://www.tiktok.com/@prova/video/${id}`);
    await page.getByRole("button", { name: "Save reference" }).click();
    const card = page.locator("article", { has: page.locator(`a[href*="${id}"]`) });
    await expect(card).toBeVisible();
    await expect(card.getByText("add a file you may use")).toBeVisible();
    await expect(card.getByRole("button", { name: "Analyse video" })).toHaveCount(0);
    await expect(card.getByText("Score: —")).toBeVisible();
    page.once("dialog", (d) => void d.accept());
    await card.getByRole("button", { name: "Delete" }).click();
    await expect(card).toHaveCount(0);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
  expect(errors).toEqual([]);
});

test("the studio starts with moving scenes, and text-only is a choice", async ({ page }) => {
  const errors = watch(page);
  await page.goto("/studio");
  await expect(page.getByRole("radio", { name: /From my brief/ })).toBeChecked();
  await expect(page.getByRole("radio", { name: /From an analysed video/ })).toBeDisabled();
  await expect(page.getByText("filmed on your own computer").or(page.getByText("Your computer is offline"))).toBeVisible();
  await page.getByRole("radio", { name: /Quick text video/ }).check();
  await expect(page.getByText("filmed on your own computer")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("Local computer explains itself", async ({ page }) => {
  const errors = watch(page);
  await page.goto("/computer");
  await expect(page.getByRole("heading", { name: "Local computer" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Create its token" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
  expect(errors).toEqual([]);
});

test("the worker's address answers only to a worker's token", async ({ request }) => {
  for (const headers of [{} as Record<string, string>, { authorization: "Bearer igw_not-a-token" }]) {
    const r = await request.post("/api/worker/claim", { headers, data: { kinds: ["render"] } });
    expect(r.status()).toBe(401);
  }
});
