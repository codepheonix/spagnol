// Scratch (not committed): drives the Update 009 acceptance run through the app's own screens and routes.
import { chromium } from "@playwright/test";
import { authenticator } from "otplib";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
const owner = JSON.parse(readFileSync("/home/claude/demo4/owner.json", "utf8"));
const B = "http://127.0.0.1:3100", OUT = "/home/claude/u13", BR = "cmy0obpua00097dk2hdevcgag"; mkdirSync(`${OUT}/shots`, { recursive: true });
const step = process.argv[2];
const b = await chromium.launch({ channel: "chrome" }), c = await b.newContext({ viewport: step === "shot-phone" ? { width: 414, height: 896 } : { width: 1280, height: 900 }, colorScheme: "dark" }), p = await c.newPage();
await p.goto(`${B}/login`); await p.locator("#email").fill(owner.email); await p.locator("#password").fill(owner.password); await p.getByRole("button", { name: "Sign in" }).click();
await p.locator("#code").waitFor(); if (Date.now() % 30_000 > 25_000) await p.waitForTimeout(6000);
await p.locator("#code").fill(authenticator.generate(owner.totp)); await p.locator("#code").press("Enter"); await p.waitForURL((u) => !u.pathname.startsWith("/login"));
const call = (path: string, method = "GET", json?: unknown) => p.evaluate(async ([path, method, json]) => { const r = await fetch(path as string, { method: method as string, headers: json ? { "content-type": "application/json" } : {}, body: json ? JSON.stringify(json) : undefined }); return { status: r.status, body: await r.json().catch(() => null) }; }, [path, method, json] as const);
console.log("select", (await call(`/api/brands/${BR}/select`, "POST")).status);

if (step === "clip") {   // a recording with its log, added through the Footage form
  const [, , , dir, shows] = process.argv;
  await p.goto(`${B}/footage`); await p.locator("#clip-file").setInputFiles(`${dir}/recording.mp4`); await p.locator("#clip-log").setInputFiles(`${dir}/steps.json`); await p.locator("#clip-shows").fill(shows!); await p.locator("#clip-rights").selectOption("mine");
  await p.getByRole("button", { name: "Add clip" }).click(); await p.getByText(shows!.slice(0, 40)).first().waitFor({ timeout: 180_000 });
  console.log("clip added;", await p.getByText(/Screen recording with \d+ logged actions/).first().textContent());
}
if (step === "clips") {   // several recordings with their logs, one after the other, through the Footage form
  for (const [dir, shows] of JSON.parse(readFileSync(process.argv[3]!, "utf8")) as Array<[string, string]>) {
    await p.goto(`${B}/footage`); await p.locator("#clip-file").setInputFiles(`${dir}/recording.mp4`); await p.locator("#clip-log").setInputFiles(`${dir}/steps.json`); await p.locator("#clip-shows").fill(shows); await p.locator("#clip-rights").selectOption("mine");
    await p.getByRole("button", { name: "Add clip" }).click(); await p.getByText(shows.slice(0, 40)).first().waitFor({ timeout: 180_000 }); console.log("clip added:", shows.slice(0, 50));
  }
}
if (step === "laws") {   // statements about the law, entered and approved through the AI Brain form
  for (const file of process.argv.slice(3)) {
    const L = JSON.parse(readFileSync(file, "utf8")) as Record<string, string>;
    await p.goto(`${B}/director`); await p.locator("#k-cat").selectOption("legal");
    for (const [id, key] of [["l-claim", "claim"], ["l-source", "source"], ["l-url", "url"], ["l-title", "lawTitle"], ["l-art", "article"], ["l-par", "paragraph"], ["l-pub", "published"], ["l-from", "applicableFrom"], ["l-where", "jurisdiction"], ["l-checked", "lastVerified"], ["l-who", "affects"], ["l-exc", "exceptions"], ["l-word", "wording"]] as const) await p.locator(`#${id}`).fill(L[key] ?? "");
    await p.locator("#l-kind").selectOption(L.kind!); await p.getByRole("button", { name: "Save item" }).click(); await p.getByText("Saved.", { exact: true }).waitFor({ timeout: 20_000 }); console.log("law saved:", L.article, L.paragraph);
  }
}
if (step === "settings") {   // the settings as saved, with the changes given as JSON
  const cur = JSON.parse(readFileSync(`${OUT}/settings.json`, "utf8")); const r = await call("/api/autopilot", "PUT", { brandId: BR, settings: cur }); console.log("settings", r.status, JSON.stringify(r.body).slice(0, 160));
}
if (step === "law") {   // a statement about the law, entered through the AI Brain form
  const L = JSON.parse(readFileSync(process.argv[3]!, "utf8")) as Record<string, string>;
  await p.goto(`${B}/director`); await p.locator("#k-cat").selectOption("legal");
  for (const [id, key] of [["l-claim", "claim"], ["l-source", "source"], ["l-url", "url"], ["l-title", "lawTitle"], ["l-art", "article"], ["l-par", "paragraph"], ["l-pub", "published"], ["l-from", "applicableFrom"], ["l-where", "jurisdiction"], ["l-checked", "lastVerified"], ["l-who", "affects"], ["l-exc", "exceptions"], ["l-word", "wording"]] as const) await p.locator(`#${id}`).fill(L[key] ?? "");
  await p.locator("#l-kind").selectOption(L.kind!); await p.getByRole("button", { name: "Save item" }).click(); await p.getByText("Saved.", { exact: true }).waitFor({ timeout: 20_000 }); console.log("law saved");
}
if (step === "run") {
  const instruction = readFileSync(process.argv[3]!, "utf8").trim();
  const r = await call("/api/campaigns", "POST", { brandId: BR, instruction, fromInstruction: true }); console.log("campaign", r.status, JSON.stringify(r.body).slice(0, 200)); if (r.body?.campaign?.id) writeFileSync(process.argv[4] ?? `${OUT}/campaign.id`, r.body.campaign.id);
}
if (step === "shot" || step === "shot-phone") { const [, , , path, name, full] = process.argv; await p.goto(`${B}${path}`); await p.waitForTimeout(2500); if (process.argv[6] === "open") await p.evaluate(() => document.querySelectorAll("details").forEach((d) => { (d as HTMLDetailsElement).open = true; })); await p.screenshot({ path: `${OUT}/shots/${name}.png`, fullPage: full !== "no" }); console.log("shot", name); }
await b.close();
