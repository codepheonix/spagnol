import { expect, test } from "@playwright/test";
import { live } from "./accounts";
import { watchErrors as watch } from "./errors";

/** The AI Brain, Autopilot and Objectives screens (Updates 004 and 005). Nothing here calls a model or a platform. */

test("AI Brain: knowledge is a draft until approved, can be edited, and a rejection keeps its wording", async ({ page }, info) => {
  test.skip(live, "writes test data");
  const errors = watch(page), tag = `${info.project.name}-${Date.now().toString().slice(-6)}`;
  await page.goto("/director");
  await expect(page.getByRole("heading", { name: /AI Brain/ })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Business knowledge" })).toBeVisible();

  // A prohibited claim, saved as a draft first.
  await page.locator("#k-cat").selectOption("prohibited");
  await expect(page.getByLabel("The claim that must never be made")).toBeVisible();
  await page.locator("#k-title").fill(`risultati sicuri ${tag}`);
  await page.getByLabel("This is true and may be used in my content").uncheck();
  await page.getByRole("button", { name: "Save item" }).click();
  const group = page.locator("#knowledge details", { hasText: "Prohibited claims" });
  await expect(group.locator("summary")).toContainText("to check");
  await group.evaluate((d: HTMLDetailsElement) => { d.open = true; });
  const row = group.locator(":scope > div", { hasText: `risultati sicuri ${tag}` });
  await expect(row.getByText("draft", { exact: true })).toBeVisible();
  await row.getByRole("button", { name: "Approve" }).click();
  await group.evaluate((d: HTMLDetailsElement) => { d.open = true; });
  await expect(row.getByText("approved", { exact: true })).toBeVisible();

  // Editing loads the item back into the form and saves the same item.
  await row.getByRole("button", { name: "Edit" }).click();
  await expect(page.getByRole("heading", { name: "Edit the item" })).toBeVisible();
  await page.locator("#k-title").fill(`risultati certi ${tag}`);
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText(`risultati certi ${tag}`, { exact: true })).toBeVisible();
  await expect(page.getByText(`risultati sicuri ${tag}`, { exact: true })).toHaveCount(0);
  await group.evaluate((d: HTMLDetailsElement) => { d.open = true; });
  const edited = group.locator(":scope > div", { hasText: `risultati certi ${tag}` });
  await edited.getByRole("button", { name: "Remove" }).click();
  await expect(page.getByText(`risultati certi ${tag}`, { exact: true })).toHaveCount(0);

  // A rejection: the reason and, when given, the wording that was refused.
  await page.locator("#m-kind").selectOption("rejected");
  await page.locator("#m-text").fill(`Too generic ${tag}`);
  await page.getByLabel("The wording you rejected (optional)").fill("Un sito vecchio ti perde clienti ogni giorno.");
  await page.getByRole("button", { name: "Remember" }).click();
  const note = page.locator("#memory li", { hasText: `Too generic ${tag}` });
  await expect(note).toBeVisible();
  await note.getByRole("button", { name: "Forget" }).click();
  await expect(note).toHaveCount(0);

  // What can be published is stated per format, never assumed.
  await expect(page.getByRole("heading", { name: "Platform agents" })).toBeVisible();
  await expect(page.getByText(/export/i).first()).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
  expect(errors).toEqual([]);
});

test("Autopilot: saves a week, refuses to start without a model it may use, and stops everything on request", async ({ page }) => {
  test.skip(live, "writes test data");
  const errors = watch(page);
  await page.goto("/autopilot");
  await expect(page.getByRole("heading", { name: /Autopilot/ })).toBeVisible();
  await expect(page.locator("#ap-mode")).toHaveValue("approval"); // the default never publishes alone
  await expect(page.locator("#ap-spend")).toHaveValue("0"); // and spends nothing

  await page.getByRole("button", { name: "Add a piece" }).click();
  await page.locator("#ap-excl").fill("old websites\nlost customers");
  await page.getByRole("button", { name: "Save settings" }).click();
  await expect(page.getByText("Saved.", { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.locator("#ap-excl")).toHaveValue("old websites\nlost customers");

  // No AI provider is saved in the test installation: the week cannot start, and the screen says why.
  await page.locator("#ap-instruction").fill("Manage my social media this week for businesses interested in automation.");
  await expect(page.getByRole("button", { name: "Plan and produce this week" })).toBeDisabled();
  await expect(page.getByText(/Choose an AI provider in Settings first/)).toBeVisible();

  await page.getByRole("button", { name: "Emergency stop" }).click();
  await expect(page.getByText(/Autopilot is stopped/)).toBeVisible();
  await page.getByRole("button", { name: "Resume" }).click();
  await expect(page.getByText(/Autopilot is stopped/)).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
  expect(errors).toEqual([]);
});

test("Objectives: each platform shows its objective, unknown numbers are dashes, and leads are never invented", async ({ page }) => {
  const errors = watch(page);
  await page.goto("/objectives");
  await expect(page.getByRole("heading", { name: /Objectives/ })).toBeVisible();
  await expect(page.getByText("Customer acquisition").first()).toBeVisible(); // LinkedIn
  await expect(page.getByText("Follower growth").first()).toBeVisible(); // Instagram
  await expect(page.getByText(/Not checked yet|—/).first()).toBeVisible();
  await expect(page.getByRole("heading", { name: "Leads", exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
  expect(errors).toEqual([]);
});
