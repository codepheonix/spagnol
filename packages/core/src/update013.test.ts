import { describe, expect, it } from "vitest";
import { OUTPUTS, VIDEO_STYLES, composeInstruction, generateSchema, referenceBasis } from "./manual";
import { discoverSchema } from "./viral";

describe("Update 013: the manual workflow's rules", () => {
  it("never calls a link watched: only a file the owner may use, once analysed, counts as footage", () => {
    expect(referenceBasis({ rights: "reference_only", mediaId: null, status: "saved", analysis: null }).basis).toBe("metadata");
    expect(referenceBasis({ rights: "reference_only", mediaId: null, status: "saved", analysis: null }).label).toMatch(/not watched/);
    expect(referenceBasis({ rights: "owned", mediaId: "m1", status: "queued", analysis: null }).basis).toBe("metadata");   // added, not analysed yet
    expect(referenceBasis({ rights: "owned", mediaId: "m1", status: "analysed", analysis: { structure: {} } }).basis).toBe("footage");
  });
  it("writes the instruction from the owner's words and says what the reference is and is not", () => {
    const t = composeInstruction("Make it more explanatory.", { title: "RAG in 5 minutes", author: "Some Channel", platform: "youtube", basis: "metadata" }, ["Instagram Reel", "LinkedIn post"], ["en", "it"]);
    expect(t).toMatch(/^Make it more explanatory\./); expect(t).toMatch(/metadata only, the footage was not watched/); expect(t).toMatch(/copy none of its words, pictures, voice or branding/);
    expect(t).toMatch(/Pieces: Instagram Reel, LinkedIn post\. English and Italian\.$/); expect(t.length).toBeLessThanOrEqual(600);
  });
  it("proposes an original adaptation when the owner leaves the box empty, and works without a reference", () => {
    expect(composeInstruction("", { title: "X", author: null, platform: "tiktok", basis: "metadata" }, ["TikTok video"], ["it"])).toMatch(/our own original version[\s\S]*Italian\.$/);
    expect(composeInstruction("", null, ["Facebook post"], ["en"])).toMatch(/^Make an original educational piece\. Pieces: Facebook post\. English\.$/);
  });
  it("offers the outputs, LinkedIn once for each destination, and says which one is not available", () => {
    expect(Object.values(OUTPUTS).map((o) => o.label)).toEqual(["Instagram Reel", "TikTok video", "YouTube Short", "YouTube long-form", "LinkedIn post, your personal profile", "LinkedIn post, your company page", "LinkedIn carousel, your personal profile", "LinkedIn carousel, your company page", "Facebook post"]);
    expect(OUTPUTS.youtube_long.built).toBe(false); expect(OUTPUTS.youtube_long.why).toMatch(/90 seconds/);
    expect(VIDEO_STYLES.explained.format).toBe("video_technical");
  });
  it("needs at least one output and one language, and allows several", () => {
    expect(generateSchema.safeParse({ brandId: "b", languages: [], outputs: ["tiktok_video"] }).success).toBe(false);
    expect(generateSchema.safeParse({ brandId: "b", languages: ["en"], outputs: [] }).success).toBe(false);
    expect(generateSchema.parse({ brandId: "b", languages: ["en", "it"], outputs: ["instagram_reel", "linkedin_post"] }).style).toBe("explained");
  });
  it("searches with duration and a minimum of views", () => {
    const q = discoverSchema.parse({ brandId: "b", query: "local ai", length: "medium", minViews: 10000, language: "it" });
    expect(q.length).toBe("medium"); expect(q.minViews).toBe(10000); expect(q.region).toBe("IT");
  });
});
