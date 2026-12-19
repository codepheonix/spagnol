import { expect, test } from "@playwright/test";
import { live } from "./accounts";
import { watchErrors } from "./errors";

/** The video maker never offers to spend without a key, and Settings shows where the key goes. */
test("Make video asks for the OpenRouter key first, and Settings has the Video card", async ({ page }) => {
  test.skip(live, "needs the seeded idea and no video key (local and CI only)");
  const errors = watchErrors(page);
  await page.goto("/brain");
  const card = page.locator("article.idea", { hasText: "E2E idea: 3 AI tools" });
  await expect(card).toBeVisible();
  await card.getByRole("button", { name: "Make video" }).click();
  await expect(card.getByText(/Add an OpenRouter key in/)).toBeVisible();
  await expect(card.getByRole("button", { name: /Generate|spend/ })).toHaveCount(0);
  await card.getByRole("link", { name: "Settings → Video" }).click();
  await expect(page).toHaveURL(/\/settings#video/);
  const video = page.locator("#video");
  await expect(video.getByRole("heading", { name: "Video (OpenRouter)" })).toBeVisible();
  await expect(video.getByRole("button", { name: "Save video key" })).toBeDisabled();
  expect(errors).toEqual([]);
});

