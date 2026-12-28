/**
 * The manual workflow (Update 013): Discover → Generate → Edit → Publish.
 * A thin layer over what already exists: references (viral.ts), the campaign engine (campaign.ts) and posts.
 * The owner chooses the reference, the outputs and the languages; no model chooses them.
 */
import { z } from "zod";
import { prisma } from "@sm/db";
import { AppError } from "./connections";
import { publishingHold } from "./queue";
import { AGENTS, FORMATS, capabilityMatrix, type AgentPlatform, type FormatId } from "./agents";
import { autopilotOf, destinationRefused, postText, startCampaign, type Destination, type Lineup } from "./campaign";
import { watchedNotes, watchedOf } from "./watch";

export const OUTPUTS = {
  instagram_reel: { label: "Instagram Reel", platform: "instagram", kind: "video", built: true },
  tiktok_video: { label: "TikTok video", platform: "tiktok", kind: "video", built: true },
  youtube_short: { label: "YouTube Short", platform: "youtube", kind: "video", built: true },
  youtube_long: { label: "YouTube long-form", platform: "youtube", kind: "video", built: false, why: "Not available yet: the video engine makes vertical videos of up to about 90 seconds." },
  linkedin_post: { label: "LinkedIn post, your personal profile", platform: "linkedin", kind: "text", format: "text_post", built: true, destination: "personal" },
  linkedin_company_post: { label: "LinkedIn post, your company page", platform: "linkedin", kind: "text", format: "text_post", built: true, destination: "company" },
  linkedin_carousel: { label: "LinkedIn carousel, your personal profile", platform: "linkedin", kind: "design", format: "pdf_carousel", built: true, destination: "personal" },
  linkedin_company_carousel: { label: "LinkedIn carousel, your company page", platform: "linkedin", kind: "design", format: "pdf_carousel", built: true, destination: "company" },
  facebook_post: { label: "Facebook post", platform: "facebook", kind: "text", format: "text_post", built: true },
} as const satisfies Record<string, { label: string; platform: AgentPlatform; kind: "video" | "text" | "design"; built: boolean; format?: FormatId; why?: string; destination?: Destination }>;
export type OutputId = keyof typeof OUTPUTS;
export const OUTPUT_IDS = Object.keys(OUTPUTS) as [OutputId, ...OutputId[]];
/** How a video is made. "explained" is the accepted approach: diagrams that explain, drawn from sources. "recorded" needs a screen recording in the Footage library. */
export const VIDEO_STYLES = { faceless: { label: "Faceless, made like the trending video (stock footage and captions)", format: "video_faceless" }, explained: { label: "Explained with diagrams", format: "video_technical" }, recorded: { label: "Recorded lesson (uses a recording from Footage)", format: "video_tutorial" }, auto: { label: "Let AI Brain choose", format: null } } as const;

export const generateSchema = z.object({
  brandId: z.string().min(1), referenceId: z.string().min(1).nullish(),
  /** "How would you like to create your version?" May be empty: AI Brain then proposes an original adaptation. */
  how: z.string().trim().max(400).default(""),
  languages: z.array(z.enum(["en", "it"])).min(1).max(2), outputs: z.array(z.enum(OUTPUT_IDS)).min(1).max(9),
  style: z.enum(["faceless", "explained", "recorded", "auto"]).default("explained"),
  /** Who writes: the model set in the app, or an outside assistant (Claude, ChatGPT) on the owner's own subscription. */
  writer: z.enum(["app", "assistant"]).default("app"),
  /** CREATE OUR VERSION: what to keep from the reference and what to change (Update 017 §3). */
  choices: z.object({ keepSubject: z.boolean().default(true), similarPacing: z.boolean().default(false), depth: z.enum(["same", "technical", "beginner"]).default("same"), demonstration: z.boolean().default(false), length: z.enum(["same", "shorter", "longer"]).default("same") }).optional(),
});
export type VersionChoices = NonNullable<z.infer<typeof generateSchema>["choices"]>;
/** The owner's choices as instructions a writer can follow. */
export function choicesText(c: VersionChoices): string {
  return [c.keepSubject ? "Keep the educational subject of the reference." : "The reference is only a starting point: a neighbouring subject is allowed.", c.similarPacing ? "Keep a similar general pace." : "",
    c.depth === "technical" ? "Explain it more technically than the reference: name the mechanism and the trade-off." : c.depth === "beginner" ? "Explain it for a complete beginner: every technical word is explained the first time it is used." : "",
    c.demonstration ? "Add one more practical step the viewer can do. Describe only what a source or a recording supports; never say that we did it." : "",
    c.length === "shorter" ? "Make it shorter than usual: the fewest scenes or lines the format allows." : c.length === "longer" ? "Make it longer than usual: use the most scenes or lines the format allows." : ""].filter(Boolean).join(" ");
}

/** What is known about a reference, and how it is known. A link alone is never called watched. */
export function referenceBasis(r: { rights: string; mediaId: string | null; status: string; analysis: unknown }): { basis: "footage" | "watched" | "metadata"; label: string } {
  const w = watchedOf(r); if (w) return { basis: "watched", label: `Watched by Gemini (${w.model}) on ${w.at.slice(0, 10)}${w.totalSeconds && w.watchedSeconds && w.watchedSeconds < w.totalSeconds ? `: the first ${Math.round(w.watchedSeconds / 60)} of ${Math.round(w.totalSeconds / 60)} minutes` : w.totalSeconds === null ? ": up to the first 20 minutes" : ", the whole video"}.` };
  return r.mediaId && r.rights !== "reference_only" && r.status === "analysed" && r.analysis
    ? { basis: "footage", label: "Analysed from the file you added: shots, pace, sound and speech were measured." }
    : { basis: "metadata", label: "Metadata only: the title, creator and public figures. The footage was not watched. To have it analysed, add a file you own or have licensed." };
}

export function composeInstruction(how: string, ref: { title: string; author: string | null; platform: string; basis: "footage" | "watched" | "metadata" } | null, labels: string[], languages: string[]): string {
  const want = how || (ref ? "Make our own original version of this subject: more explanatory, with our own demonstrations and words." : "Make an original educational piece.");
  const about = ref ? ` Reference (${ref.basis === "watched" ? "watched; the notes are below" : ref.basis === "footage" ? "its pace was measured from a file" : "metadata only, the footage was not watched"}): "${ref.title.slice(0, 160)}"${ref.author ? ` by ${ref.author.slice(0, 60)}` : ""} on ${ref.platform}. Take the subject and what makes it useful; copy none of its words, pictures, voice or branding.` : "";
  return `${want}${about} Pieces: ${labels.join(", ")}. ${languages.map((l) => (l === "it" ? "Italian" : "English")).join(" and ")}.`.slice(0, 600);
}

/** GENERATE: starts the making of the chosen outputs from the chosen reference. Returns the campaign to watch. */
export async function generateFromReference(userId: string, raw: z.input<typeof generateSchema>, by?: string) {
  const input = generateSchema.parse(raw), off = input.outputs.filter((o) => !OUTPUTS[o].built);
  if (off.length) throw new AppError(`${off.map((o) => OUTPUTS[o].label).join(", ")}: ${(OUTPUTS[off[0]!] as { why?: string }).why ?? "not available yet"}`, 422, "output_unavailable");
  const ref = input.referenceId ? await prisma.videoReference.findFirst({ where: { id: input.referenceId, brandId: input.brandId, brand: { ownerId: userId } } }) : null;
  if (input.referenceId && !ref) throw new AppError("That reference was not found in this workspace.", 404, "not_found");
  const basis = ref ? referenceBasis(ref).basis : "metadata";
  const about = (input.how || ref?.title || "").slice(0, 200), languages = [...new Set(input.languages)];
  const pieces = input.outputs.map((o) => ({ platform: OUTPUTS[o].platform as AgentPlatform, kind: OUTPUTS[o].kind, about }));
  const slots = input.outputs.map((o) => { const out = OUTPUTS[o] as { platform: AgentPlatform; kind: "video" | "text" | "design"; format?: FormatId }, vf = out.kind === "video" ? VIDEO_STYLES[input.style].format : null, format = out.format ?? (vf && AGENTS[out.platform].formats.includes(vf as FormatId) ? vf : null);
    const destination = (OUTPUTS[o] as { destination?: Destination }).destination; return { platform: out.platform, kind: out.kind, language: languages[0]!, ...(destination ? { destination } : {}), ...(about ? { about } : {}), ...(format ? { format } : {}) }; });
  const instruction = composeInstruction(input.how, ref ? { title: ref.title, author: ref.author, platform: ref.platform, basis } : null, input.outputs.map((o) => OUTPUTS[o].label), languages);
  const c = await startCampaign(userId, input.brandId, instruction, "manual", { ...(input.writer === "assistant" ? { writer: { name: by ?? "your assistant" } } : {}), preset: { lineup: { pieces, languages } as Lineup, slots, referenceId: ref?.id ?? null, notes: [input.choices ? choicesText(input.choices) : "", ref && watchedOf(ref) ? watchedNotes(watchedOf(ref)!) : ""].filter(Boolean).join("\n\n") } });
  return { campaignId: c.id, instruction, pieces: pieces.length * languages.length };
}

// ---------------------------------------------------------------------------------------------
// PUBLISH: one board of connected accounts and finished pieces; a rehearsal that sends nothing.
// ---------------------------------------------------------------------------------------------
export async function publishBoard(userId: string, brandId: string) {
  const brand = await prisma.brand.findFirst({ where: { id: brandId, ownerId: userId, archivedAt: null } }); if (!brand) throw new AppError("Workspace not found.", 404, "not_found");
  const [accounts, items, matrix] = await Promise.all([
    prisma.socialAccount.findMany({ where: { brandId }, orderBy: { createdAt: "asc" }, select: { id: true, provider: true, accountType: true, displayName: true, username: true, status: true } }),
    prisma.campaignItem.findMany({ where: { brandId, status: { in: ["ready", "approved", "scheduled", "published"] } }, orderBy: { updatedAt: "desc" }, take: 60, include: { campaign: { select: { id: true, instruction: true } } } }),
    capabilityMatrix(brandId),
  ]);
  const posts = await prisma.post.findMany({ where: { id: { in: items.flatMap((i) => (i.postId ? [i.postId] : [])) } }, include: { targets: { select: { status: true, remoteUrl: true, remotePostId: true, lastError: true, publishedAt: true, socialAccountId: true } } } });
  const pieces = items.map((i) => { const route = matrix.find((r) => r.platform === i.platform && r.format === i.format), provider = AGENTS[i.platform as AgentPlatform]?.provider ?? i.platform, post = posts.find((p) => p.id === i.postId) ?? null;
    return { id: i.id, campaignId: i.campaignId, destination: (i.brief as { destination?: Destination } | null)?.destination ?? null, platform: i.platform, provider, format: i.format, label: FORMATS[i.format as FormatId]?.label ?? i.format, language: i.language, status: i.status, title: ((i.brief as { subject?: string } | null)?.subject ?? "").slice(0, 120), scheduledFor: i.scheduledFor?.toISOString() ?? null, postId: i.postId, publishable: route?.route === "publish", why: route?.route === "publish" ? null : route?.why ?? "This kind of piece is exported, not published directly.", mediaIds: i.mediaIds,
      receipts: (post?.targets ?? []).map((t) => ({ status: t.status as string, url: t.remoteUrl, remoteId: t.remotePostId, error: t.lastError, at: t.publishedAt?.toISOString() ?? null })) }; });
  return { hold: await publishingHold(), paused: autopilotOf(brand).paused, timezone: brand.timezone || "Europe/Rome", accounts: accounts.map((a) => ({ ...a, connected: a.status === "connected" })), pieces };
}

export const rehearseSchema = z.object({ brandId: z.string().min(1), rows: z.array(z.object({ itemId: z.string().min(1), accountId: z.string().min(1), at: z.string().datetime().nullish() })).min(1).max(30) });
/** Says exactly what would be sent, to which account and when, and why any row could not go. Creates nothing and sends nothing. */
export async function rehearsePublish(userId: string, raw: z.infer<typeof rehearseSchema>) {
  const input = rehearseSchema.parse(raw), board = await publishBoard(userId, input.brandId), { policyOf } = await import("./autonomy"), seen = new Set<string>();
  const rows = await Promise.all(input.rows.map(async (r) => {
    const piece = board.pieces.find((p) => p.id === r.itemId), account = board.accounts.find((a) => a.id === r.accountId), item = piece ? await prisma.campaignItem.findUnique({ where: { id: piece.id } }) : null;
    const stop = (why: string) => ({ itemId: r.itemId, accountId: r.accountId, wouldSend: false, why, text: null as string | null, media: 0, at: r.at ?? null });
    if (!piece || !item) return stop("This piece is not finished or not in this workspace.");
    if (!account) return stop("This account is not in this workspace.");
    if (!account.connected) return stop(`${account.displayName ?? account.provider} is not connected (state: ${account.status}). Reconnect it in Social connections.`);
    if (account.provider !== piece.provider) return stop(`This piece was made for ${piece.platform}; the account is ${account.provider}.`);
    const wrong = destinationRefused(item, account); if (wrong) return stop(wrong);
    if (!piece.publishable) return stop(piece.why ?? "Cannot be published directly.");
    if (piece.status === "scheduled" || piece.status === "published") return stop(`Already ${piece.status}: it will not be sent twice.`);
    if (seen.has(piece.id)) return stop("The same piece is chosen twice: it would be sent once."); seen.add(piece.id);
    if (board.paused) return stop("Autopilot is stopped: nothing can be scheduled until you resume it.");
    const pol = await policyOf(account.id); if (pol.paused) return stop("This account is paused."); if (pol.mode === "drafts") return stop("This account takes drafts only.");
    if (r.at && new Date(r.at).getTime() < Date.now() - 60_000) return stop("That time is in the past.");
    return { itemId: r.itemId, accountId: r.accountId, wouldSend: true, why: null as string | null, text: postText(item.format as FormatId, item.content).slice(0, 1200), media: item.mediaIds.length, at: r.at ?? null };
  }));
  return { rehearsal: true, sent: 0, created: 0, rows };
}
