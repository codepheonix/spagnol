import { expect, test } from "@playwright/test";
import { live, stranger } from "./accounts";

test("Connections shows the BrightBean panel for the workspace", async ({ page }) => {
  await page.goto("/connections");
  const panel = page.locator("section", { has: page.getByRole("heading", { name: /^BrightBean for / }) });
  await expect(panel).toBeVisible();
  if (live) {
    // A fresh test account has no BrightBean: the connect button must be there and work as a button.
    await expect(panel.getByRole("button", { name: /Connect with BrightBean|Synchronize accounts/ })).toBeVisible();
    return;
  }
  await expect(panel.getByText("@igeraldit")).toBeVisible();
  await expect(panel.getByText("Reconnect in BrightBean")).toBeVisible();
  await expect(panel.getByRole("button", { name: "Synchronize accounts" })).toBeVisible();
});

test("platforms without their own connection open the BrightBean route", async ({ page }) => {
  await page.goto("/connections?connect=linkedin");
  const dialog = page.locator("dialog[open]");
  await expect(dialog.getByRole("heading", { name: "Connect LinkedIn" })).toBeVisible();
  await expect(dialog.getByText(/Recommended: through BrightBean/)).toBeVisible();
  await dialog.getByRole("button", { name: "Close" }).click();
  await expect(page.locator("dialog[open]")).toHaveCount(0);
});

test("Integrations lists BrightBean as free and never as a paid plan", async ({ page }) => {
  await page.goto("/integrations");
  const row = page.getByRole("row", { name: /BrightBean/ });
  await expect(row).toBeVisible();
  await expect(row).toContainText("Free plan");
});

test("one owner never sees another owner's workspace or accounts", async ({ page }) => {
  test.skip(live, "needs the seeded stranger");
  for (const path of ["/accounts", "/organizations", "/connections"]) {
    await page.goto(path);
    await expect(page.locator("body")).not.toContainText(stranger.workspace);
    await expect(page.locator("body")).not.toContainText("stranger_secret_account");
  }
});
