// Scratch (not committed): screenshots for the review package.
import { chromium } from "@playwright/test";
import { readFileSync } from "node:fs";
const B = "http://127.0.0.1:3100", OUT = "/home/claude/demo4/package/screenshots", CID = readFileSync("/home/claude/demo4/campaign.id", "utf8").trim();
const b = await chromium.launch({ channel: "chrome" }), c = await b.newContext({ viewport: { width: 1280, height: 900 }, colorScheme: "dark", storageState: "/home/claude/demo4/state.json" }), p = await c.newPage();
const shot = async (path: string, name: string, before?: () => Promise<void>) => { await p.goto(B + path); await p.waitForLoadState("networkidle").catch(() => undefined); if (before) await before(); await p.waitForTimeout(700); await p.screenshot({ path: `${OUT}/${name}.png`, fullPage: true }); console.log("shot", name, p.url().replace(B, "")); };
await shot("/director", "1-ai-brain", async () => { await p.locator("#memory details").last().evaluate((d: HTMLDetailsElement) => (d.open = true)).catch(() => undefined); });
await shot("/autopilot", "2-autopilot");
await shot(`/autopilot/${CID}`, "3-the-week-with-diversity-report-and-checks");
await shot("/objectives", "4-objectives-and-leads");
await shot("/settings", "5-ai-provider-settings");
const m = await b.newContext({ viewport: { width: 390, height: 844 }, colorScheme: "light", storageState: "/home/claude/demo4/state.json", deviceScaleFactor: 2 }), q = await m.newPage();
await q.goto(`${B}/autopilot/${CID}`); await q.waitForLoadState("networkidle").catch(() => undefined); await q.screenshot({ path: `${OUT}/3b-the-week-on-a-phone.png`, fullPage: false }); console.log("shot phone");
await b.close();
