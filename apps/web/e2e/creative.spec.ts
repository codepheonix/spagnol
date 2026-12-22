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

test("Footage: a clip needs a stated right, stock needs a key, paid AI clips are off", async ({ page }) => {
  await page.goto("/footage");
  await expect(page.getByRole("heading", { name: "Add your own clip" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Add clip" })).toBeDisabled(); // no file, no description, no right chosen
  await expect(page.locator("#stock-src")).toContainText("Pexels (needs a free key)");
  await expect(page.locator("#stock-src")).toContainText("Wikimedia Commons (off)");
  await expect(page.getByText("No AI video service is on.")).toBeVisible();
});

test("Settings: every paid video service starts off, with a limit of $0", async ({ page }) => {
  await page.goto("/settings");
  const card = page.locator("#ai-video");
  await expect(card.getByText("Approved this month: $0.00 of $0.00.")).toBeVisible();
  for (const name of ["OpenRouter", "Runway", "Kling", "Higgsfield"]) await expect(card.getByText(name, { exact: true })).toBeVisible();
  await expect(card.getByRole("button", { name: "Turn on" }).first()).toBeDisabled(); // no key saved, so nothing to turn on
  await expect(page.locator("#ai-provider")).toContainText("A model on my own computer (free)");
  await expect(page.locator("#ai-provider")).toContainText("OpenAI");
});

test("AI Video Studio: the owner chooses where the pictures come from", async ({ page }) => {
  await page.goto("/studio");
  await expect(page.locator("#studio-pictures")).toContainText("Free, on my computer");
  await expect(page.locator("#studio-pictures")).toContainText("Paid AI clips");
  await page.locator("#studio-pictures").selectOption("external_ai");
  await expect(page.getByText("Making a video never buys one.")).toBeVisible();
});

test("with a model on the owner's computer chosen, the AI pages still open", async ({ page }) => {
  test.skip(live, "changes a setting");
  await page.goto("/settings");
  await page.locator("#ai-provider").selectOption("local");
  await page.locator("#ai-model").fill("test-model");
  await page.getByRole("button", { name: "Save", exact: true }).first().click();
  await expect(page.getByText("now writes with the model on your computer")).toBeVisible();
  expect((await page.goto("/ai"))?.status()).toBe(200);
  await expect(page.getByText("your own computer").first()).toBeVisible();
  expect((await page.goto("/studio"))?.status()).toBe(200);
  await expect(page.getByText("at no cost")).toBeVisible();
  // Back to no provider, so the other tests start clean.
  await page.goto("/settings");
  page.once("dialog", (d) => void d.accept());
  await page.getByRole("button", { name: "Remove key" }).click();
  await expect(page.locator(".badge", { hasText: "not set" }).first()).toBeVisible();
});
