import { test, type Page } from "@playwright/test";

/**
 * Known, tracked issue (docs/testing/e2e.md): React #418 appears on about 1 live load in 20 since
 * Next.js 16 (1 in 3 before). React recovers by re-rendering on the client; nothing visible changes.
 * It is recorded on the test as a "known-issue" annotation instead of failing the run.
 * Every other script error still fails the test.
 */
const KNOWN = [/Minified React error #418/];

export function watchErrors(page: Page) {
  const errors: string[] = [];
  const record = (text: string) => {
    if (KNOWN.some((k) => k.test(text))) test.info().annotations.push({ type: "known-issue", description: `React #418 on ${page.url()}` });
    else errors.push(text);
  };
  page.on("pageerror", (e) => record(`pageerror: ${String(e).slice(0, 200)}`));
  page.on("console", (m) => {
    if (m.type() === "error" && !/Failed to load resource|favicon/i.test(m.text())) record(`console: ${m.text().slice(0, 200)}`);
  });
  return errors;
}
