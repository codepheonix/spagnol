// Still designs: every page as a PNG, and the whole set as one PDF when asked. Drawn in Chrome from scenes/design.*.
import { mkdir, rm } from "node:fs/promises";
import path from "node:path";
import { serveScenes } from "./capture.mjs";

/** @returns {{ images: string[], pdf: string | null, fits: boolean[] }} */
export async function renderDesign(payload, outDir) {
  if (!Array.isArray(payload?.slides) || !payload.slides.length || payload.slides.length > 14) throw new Error("A design needs 1 to 14 pages.");
  const [w, h] = payload.size;
  if (!(w >= 600 && w <= 2000 && h >= 600 && h <= 2400)) throw new Error("The page size is out of range.");
  await rm(outDir, { recursive: true, force: true }); await mkdir(outDir, { recursive: true });
  const { chromium } = await import("playwright-core"), exe = process.env.CREATIVE_CHROME_PATH || undefined;
  const browser = await chromium.launch({ executablePath: exe, channel: exe ? undefined : (process.env.CREATIVE_CHROME_CHANNEL || "chrome"), args: ["--font-render-hinting=none", "--force-color-profile=srgb"] });
  const srv = await serveScenes();
  try {
    const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
    await page.goto(new URL("design.html", srv.url).href);
    await page.waitForFunction(() => window.__ready === true);
    const fits = await page.evaluate((d) => window.__design(d), payload), images = [];
    const slides = page.locator(".slide");
    for (let i = 0; i < payload.slides.length; i++) { const file = path.join(outDir, `${String(i + 1).padStart(2, "0")}.png`); await slides.nth(i).screenshot({ path: file, type: "png" }); images.push(file); }
    let pdf = null;
    if (payload.pdf) { pdf = path.join(outDir, "document.pdf"); await page.emulateMedia({ media: "screen" }); await page.pdf({ path: pdf, width: `${w}px`, height: `${h}px`, printBackground: true, margin: { top: "0", right: "0", bottom: "0", left: "0" } }); }
    return { images, pdf, fits };
  } finally { await browser.close(); await srv.close?.(); }
}
