/**
 * The platform agents of the AI Brain. Each one is a different editor: its own purpose, voice, formats and
 * things it refuses to write. The business objective of a platform (Update 005) decides what its content
 * is for and which numbers count as success; the owner can change it per platform and per account.
 */
import { prisma } from "@sm/db";
import { getAdapter, type Capability, type ProviderId } from "@sm/integrations";

export const AGENT_PLATFORMS = ["instagram", "tiktok", "linkedin", "facebook", "youtube", "x"] as const;
export type AgentPlatform = (typeof AGENT_PLATFORMS)[number];

// ---------- business objectives ----------
export interface Metric { key: string; label: string; from: "analytics" | "leads" }
export const OBJECTIVES = {
  leads: { label: "Customer acquisition", aim: "Generate qualified business leads: pricing enquiries, quotation requests, consultation bookings, direct messages from potential customers, professional authority.", sell: "A clear, calm invitation to ask for an estimate or a consultation is welcome at the end.", cta: { it: ["Richiedi un preventivo personalizzato.", "Scopri quanto costa il tuo progetto.", "Prenota una consulenza.", "Contattami per conoscere i nostri servizi."], en: ["Request a project estimate.", "Discuss your business requirements.", "Book a consultation."] },
    metrics: [{ key: "leads", label: "Qualified leads", from: "leads" }, { key: "pricing", label: "Pricing enquiries", from: "leads" }, { key: "quotation", label: "Quotation requests", from: "leads" }, { key: "consultation", label: "Consultation requests", from: "leads" }, { key: "customers", label: "Confirmed customers", from: "leads" }, { key: "revenue", label: "Attributable revenue", from: "leads" }] },
  followers: { label: "Follower growth", aim: "Increase genuine, relevant followers: content people save, share and watch to the end, and that makes them visit the profile.", sell: "This is not a sales advert. No price, no quotation. At most one soft invitation to follow or save.", cta: { it: ["Salva il post per dopo.", "Seguici per altri esempi."], en: ["Save this for later.", "Follow for more."] },
    metrics: [{ key: "followers_gained", label: "Followers gained", from: "analytics" }, { key: "shares", label: "Shares", from: "analytics" }, { key: "saves", label: "Saves", from: "analytics" }, { key: "profile_visits", label: "Profile visits", from: "analytics" }] },
  discovery: { label: "Discovery and follower growth", aim: "Reach new people and gain followers through curiosity, entertainment, experiments with unexpected results and practical tutorials, in natural spoken language.", sell: "Never an advert. No price, no service list. End with a reason to follow the series.", cta: { it: ["Seguimi per il prossimo esperimento."], en: ["Follow for the next experiment."] },
    metrics: [{ key: "followers_gained", label: "Followers gained", from: "analytics" }, { key: "reach", label: "Reach", from: "analytics" }, { key: "watch_time", label: "Watch duration", from: "analytics" }, { key: "completion_rate", label: "Completion rate", from: "analytics" }] },
  subscribers: { label: "Subscriber growth", aim: "Increase genuine subscribers with search-friendly tutorials, demonstrations and comparisons that are worth watching to the end.", sell: "No sales pitch. Invite the viewer to subscribe for the series.", cta: { it: ["Iscriviti per i prossimi tutorial."], en: ["Subscribe for the next tutorial."] },
    metrics: [{ key: "subscribers_gained", label: "Subscribers gained", from: "analytics" }, { key: "watch_time", label: "Watch time", from: "analytics" }, { key: "returning_viewers", label: "Returning viewers", from: "analytics" }, { key: "audience_retention", label: "Audience retention", from: "analytics" }] },
  local_leads: { label: "Local business leads", aim: "Practical content for small businesses, entrepreneurs, freelancers and local shops that makes them ask about a relevant service.", sell: "A friendly invitation to write or call is welcome at the end.", cta: { it: ["Scrivici per parlarne.", "Contattaci per una consulenza."], en: ["Message us to talk it through."] },
    metrics: [{ key: "leads", label: "Service enquiries", from: "leads" }, { key: "customers", label: "Confirmed customers", from: "leads" }, { key: "reach", label: "Reach", from: "analytics" }] },
  authority: { label: "Technical authority", aim: "Be worth following for people who build software: precise observations, things learnt while building, honest opinions.", sell: "No selling at all.", cta: { it: [], en: [] },
    metrics: [{ key: "followers_gained", label: "Followers gained", from: "analytics" }, { key: "impressions", label: "Impressions", from: "analytics" }] },
} as const satisfies Record<string, { label: string; aim: string; sell: string; cta: { it: readonly string[]; en: readonly string[] }; metrics: readonly Metric[] }>;
export type ObjectiveId = keyof typeof OBJECTIVES;
export const OBJECTIVE_IDS = Object.keys(OBJECTIVES) as [ObjectiveId, ...ObjectiveId[]];
/** The owner's starting strategy for LinkedIn (Update 005). Editable per workspace. */
export const LEADS_MIX = { "Business problem-solving": 30, "Real project demonstrations": 25, "Educational authority content": 20, "Professional industry insights": 15, "Direct commercial offers": 10 } as const;

// ---------- formats ----------
export const FORMATS = {
  video_showcase: { label: "Cinematic video of real work", kind: "video", needs: "publish_video", built: true },
  video_transformation: { label: "Before-and-after website transformation", kind: "video", needs: "publish_video", built: true },
  video_experiment: { label: "Technology experiment or demonstration", kind: "video", needs: "publish_video", built: true },
  video_explainer: { label: "Conversational explainer with animated words and diagrams", kind: "video", needs: "publish_video", built: true },
  video_faceless: { label: "Faceless video: licensed stock footage behind big captions, in the style of a trending video", kind: "video", needs: "publish_video", built: true },
  video_demo: { label: "Software demonstration", kind: "video", needs: "publish_video", built: true },
  video_tutorial: { label: "Tutorial built on a real screen recording", kind: "video", needs: "publish_video", built: true },
  video_technical: { label: "Technical explanation with diagrams drawn from sources", kind: "video", needs: "publish_video", built: true },
  carousel: { label: "Swipeable image carousel", kind: "design", needs: "publish_carousel", built: true },
  pdf_carousel: { label: "PDF document carousel", kind: "design", needs: "publish_document", built: true },
  image_post: { label: "Post with an original graphic", kind: "design", needs: "publish_image", built: true },
  story: { label: "Story", kind: "design", needs: "publish_story", built: true },
  thumbnail: { label: "Thumbnail", kind: "design", needs: null, built: true },
  text_post: { label: "Written post", kind: "text", needs: "publish_text", built: true },
  thread: { label: "Thread of connected posts", kind: "text", needs: "publish_text", built: true },
  article: { label: "Long-form article", kind: "text", needs: null, built: true },
  poll: { label: "Poll draft", kind: "text", needs: null, built: true },
} as const satisfies Record<string, { label: string; kind: "video" | "design" | "text"; needs: Capability | null; built: boolean }>;
export type FormatId = keyof typeof FORMATS;
export const FORMAT_IDS = Object.keys(FORMATS) as [FormatId, ...FormatId[]];
/** Formats whose pictures have not been produced by the engine yet, named so nobody takes them for working. */
export const NOT_BUILT = ["Realistic AI-generated scenes (needs a paid or local video model, both off)", "Human-presenter footage (needs the owner's own recordings and consent)", "UGC-style videos with people (same)"] as const;

// ---------- the agents ----------
export interface Agent { id: AgentPlatform; label: string; objective: ObjectiveId; role: string; voice: string; makes: string[]; avoids: string[]; formats: FormatId[]; maxChars: number; hashtags: [number, number]; provider: ProviderId | null }
export const AGENTS: Record<AgentPlatform, Agent> = {
  instagram: { id: "instagram", label: "Instagram agent", objective: "followers", provider: "instagram", maxChars: 2200, hashtags: [3, 8],
    role: "You are the Instagram creative editor. Instagram is a visual medium: every piece must be worth saving or sharing for what it shows.",
    voice: "Few words, confident, concrete. The picture carries the idea; the caption adds one useful thing.",
    makes: ["premium cinematic Reels", "website transformations and before-and-after reveals", "product showcases", "technology demonstrations", "educational carousels", "stories", "behind-the-scenes content"],
    avoids: ["sales adverts", "walls of text", "generic stock ideas", "more than one idea per slide"],
    formats: ["video_showcase", "video_transformation", "video_faceless", "carousel", "story", "video_demo", "video_tutorial", "video_technical"] },
  tiktok: { id: "tiktok", label: "TikTok agent", objective: "discovery", provider: "tiktok", maxChars: 2200, hashtags: [2, 5],
    role: "You are the TikTok creator. You talk like a person showing a friend something surprising, in the first person.",
    voice: "Spoken, informal, curious. Short sentences. Start in the middle of the action. Say what you tried and what happened.",
    makes: ["technology experiments with a real result", "AI challenges", "myth-busting", "fast explanations of one concept", "relatable situations from running a business or writing software", "point-of-view stories"],
    avoids: ["sounding like a corporate advert", "company slogans", "\"contact us\" endings", "formal language"],
    formats: ["video_experiment", "video_faceless", "video_explainer", "video_demo", "video_tutorial", "video_technical"] },
  linkedin: { id: "linkedin", label: "LinkedIn agent", objective: "leads", provider: "linkedin", maxChars: 3000, hashtags: [0, 3],
    role: "You are the LinkedIn editor. You write for owners and managers who decide about websites, software and AI, and you earn their trust with useful, original professional knowledge.",
    voice: "Professional, direct, first person. One clear idea, explained with a concrete example from real work. No hype.",
    makes: ["written posts with one professional idea", "founder insights from genuine experience", "educational PDF carousels", "technical architecture explanations", "business process breakdowns", "professional opinions", "summaries of industry research with the source named"],
    avoids: ["generic motivational posts", "fabricated experience", "engagement bait such as asking for a comment or a like", "excessive self-promotion", "more than three hashtags"],
    formats: ["text_post", "pdf_carousel", "carousel", "article", "poll", "video_explainer", "video_tutorial", "video_technical"] },
  facebook: { id: "facebook", label: "Facebook agent", objective: "local_leads", provider: "facebook", maxChars: 5000, hashtags: [0, 3],
    role: "You are the Facebook editor for local businesses. You write for shop owners, craftsmen, freelancers and small companies in the area.",
    voice: "Warm, plain, practical. Explain one thing a business owner can use this week, in everyday words.",
    makes: ["local business education", "service explanations", "practical tutorials", "answers to questions customers really ask", "relatable business problems"],
    avoids: ["jargon", "English buzzwords in Italian text", "pressure to buy"],
    formats: ["image_post", "text_post", "carousel", "video_demo", "video_tutorial", "video_technical"] },
  youtube: { id: "youtube", label: "YouTube agent", objective: "subscribers", provider: "youtube", maxChars: 5000, hashtags: [0, 3],
    role: "You are the YouTube educator. People find your videos by searching for how to do something, and stay because the demonstration is real.",
    voice: "Clear teacher. Say what the viewer will learn, show it step by step, sum it up.",
    makes: ["YouTube Shorts", "technical tutorials", "AI application demonstrations", "software comparisons", "educational explainers", "search-oriented titles"],
    avoids: ["clickbait that the video does not deliver", "vague titles"],
    formats: ["video_demo", "video_faceless", "video_explainer", "video_experiment", "thumbnail", "article", "video_tutorial", "video_technical"] },
  x: { id: "x", label: "X agent", objective: "authority", provider: "x", maxChars: 280, hashtags: [0, 1],
    role: "You are the X writer: a developer sharing what you learnt while building.",
    voice: "Dense, specific, technical. Each post stands on its own and adds one fact or one opinion.",
    makes: ["short technical opinions", "industry commentary", "developer insights", "educational threads", "product development updates"],
    avoids: ["hashtag walls", "marketing language", "threads that only repeat one point"],
    formats: ["thread", "text_post"] },
};

/** Per platform, and per account when the owner set one: what this workspace wants from it. */
export function objectiveOf(objectives: Record<string, { objective?: string; accounts?: Record<string, { objective?: string }> }> | undefined, platform: AgentPlatform, accountId?: string | null): ObjectiveId {
  const o = objectives?.[platform], v = (accountId && o?.accounts?.[accountId]?.objective) || o?.objective;
  return (OBJECTIVE_IDS as string[]).includes(String(v)) ? (v as ObjectiveId) : AGENTS[platform].objective;
}

export interface Route { platform: AgentPlatform; format: FormatId; route: "publish" | "export"; why: string }
/** For every format an agent can make: can a connected account publish it directly, or is it an export to post by hand? */
export async function capabilityMatrix(brandId: string): Promise<Route[]> {
  const accounts = await prisma.socialAccount.findMany({ where: { brandId, status: "connected" }, select: { provider: true, backend: true } });
  return AGENT_PLATFORMS.flatMap((p) => AGENTS[p].formats.map((f): Route => {
    const need = FORMATS[f].needs, mine = accounts.filter((a) => a.provider === AGENTS[p].provider);
    if (!need) return { platform: p, format: f, route: "export", why: "Prepared as a file or text to use by hand." };
    if (!mine.length) return { platform: p, format: f, route: "export", why: `No ${p === "x" ? "X" : p[0]!.toUpperCase() + p.slice(1)} account is connected.` };
    if (f === "thread") return { platform: p, format: f, route: "export", why: "Publishing connected posts as one thread is not built." };
    const ok = mine.some((a) => { try { return getAdapter(a.provider as ProviderId, a.backend).descriptor.capabilities[need] === "supported"; } catch { return false; } });
    return ok ? { platform: p, format: f, route: "publish", why: "The connected account's provider supports it." } : { platform: p, format: f, route: "export", why: `The connected provider does not offer "${need.replace("publish_", "")}" publishing.` };
  }));
}
