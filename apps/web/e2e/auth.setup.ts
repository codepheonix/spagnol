import { expect, test as setup } from "@playwright/test";
import { authenticator } from "otplib";
import { live, owner } from "./accounts";

/** Signs the test owner in once (password, then the authenticator code) and saves the session. */
setup("sign in with password and two-factor code", async ({ page }) => {
  setup.skip(live && !(owner.email && owner.password), "E2E_EMAIL / E2E_PASSWORD not set for the live run");
  await page.goto("/login");
  await page.locator("#email").fill(owner.email);
  await page.locator("#password").fill(owner.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  const code = page.locator("#code");
  await code.waitFor({ timeout: 15_000 });
  expect(owner.totp, "the test account must have two-factor sign-in").toBeTruthy();
  // Avoid the last seconds of a 30 s window so the code is still valid when it arrives.
  if (Date.now() % 30_000 > 26_000) await page.waitForTimeout(30_000 - (Date.now() % 30_000) + 500);
  await code.fill(authenticator.generate(owner.totp));
  await code.press("Enter");
  await page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 20_000 });
  await page.context().storageState({ path: "e2e/.auth/owner.json" });
});
