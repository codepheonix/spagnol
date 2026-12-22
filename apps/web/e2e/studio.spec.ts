import { expect, test } from "@playwright/test";
import { live } from "./accounts";
import { watchErrors } from "./errors";

test("AI Video Studio offers the example brief and needs an AI provider before generating", async ({ page }) => {
  test.skip(live, "local and CI only (no AI key there)");
  const errors = watchErrors(page);
  await page.goto("/studio");
  await expect(page.getByRole("heading", { name: /AI Video Studio/ })).toBeVisible();
  await page.getByRole("button", { name: "Use the example brief" }).click();
  await expect(page.getByLabel("What should the videos say?")).toHaveValue(/@variants:3/);
  await expect(page.getByRole("button", { name: "Generate videos" })).toBeDisabled();
  expect(errors).toEqual([]);
});

test("Approval Centre: the video plays, and approving schedules a post", async ({ page }, info) => {
  test.skip(live, "needs the seeded studio video (local and CI only)");
  // One seeded video: the desktop run approves it; the phone run checks playback on the same card.
  const approve = info.project.name === "desktop-dark";
  const errors = watchErrors(page);
  await page.goto("/approvals");
  const card = page.locator("article.approval", { hasText: "Il tuo sito perde clienti?" }).first();
  await expect(card).toBeVisible();
  const video = card.locator("video");
  await expect.poll(async () => video.evaluate((v: HTMLVideoElement) => v.readyState), { timeout: 15_000 }).toBeGreaterThanOrEqual(1);
  const meta = await video.evaluate((v: HTMLVideoElement) => ({ w: v.videoWidth, h: v.videoHeight, d: Math.round(v.duration) }));
  expect(meta).toEqual({ w: 1080, h: 1920, d: 6 });
  await expect(card.getByRole("link", { name: "Download MP4" })).toHaveAttribute("href", /download=1/);
  if (!approve) return;
  await expect(card.getByRole("button", { name: "Approve and schedule" })).toBeDisabled(); // no account picked yet
  await card.getByLabel(/E2E test channel/).check();
  await card.getByRole("button", { name: "Approve and schedule" }).click();
  // The confirmation shows until the list refreshes and the card moves to "Earlier", where it says the same thing: either is proof.
  await expect(page.getByText(/Scheduled: 1 post/).or(page.getByText(/Scheduled for .* 1 post in/)).first()).toBeVisible();
  await page.reload();
  await expect(page.locator("article.approval", { hasText: "Il tuo sito perde clienti?" }).first().getByText(/Scheduled for/)).toBeVisible();
  expect(errors).toEqual([]);
});
