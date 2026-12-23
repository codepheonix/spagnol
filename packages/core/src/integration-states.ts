/**
 * One page for every outside service (Update 011 §6): what state it is really in and exactly what the owner does to switch it on.
 * The six states are the Founder's. A state is read from records: "verified with real data" needs a real run that returned
 * results, with its date and count; an adapter that was only written is "implemented" and nothing more.
 */
import { providerBoard, type ProviderRow } from "./continuous";

export type IntegrationState = "implemented" | "credentials_required" | "approval_required" | "connected" | "verified_with_real_data" | "unavailable";
export const INTEGRATION_STATES: Record<IntegrationState, { label: string; means: string }> = {
  implemented: { label: "Implemented", means: "The code is written and needs nothing from you. No real result has been recorded here yet." },
  credentials_required: { label: "Credentials required", means: "Works once you paste a key you can create yourself in a few minutes." },
  approval_required: { label: "Approval required", means: "The provider must approve an application first. Only you can apply." },
  connected: { label: "Connected", means: "The provider accepted the credentials. No result has been read through them yet." },
  verified_with_real_data: { label: "Verified with real data", means: "A real request returned real results, on the date shown." },
  unavailable: { label: "Unavailable", means: "Cannot be used: the reason is stated." },
};

/** The state a discovery provider is in, from what its runs recorded. */
export function integrationState(r: Pick<ProviderRow, "state" | "lastResults" | "lastSuccess">): IntegrationState {
  if (r.state === "approval_required") return "approval_required";
  if (r.state === "credentials_required") return "credentials_required";
  if (r.state === "unavailable" || r.state === "rate_limited") return r.lastSuccess && (r.lastResults ?? 0) > 0 && r.state === "rate_limited" ? "verified_with_real_data" : "unavailable";
  if ((r.state === "available" || r.state === "connected") && r.lastSuccess && (r.lastResults ?? 0) > 0) return "verified_with_real_data";
  return r.state === "connected" ? "connected" : "implemented";
}

export interface Activation { /** Where the owner goes. */ url: string | null; /** What it costs, as far as the provider publishes it. */ cost: string; minutes: string; steps: string[]; permissions: string[]; /** Text prepared for the provider's application form. Never sent by the app. */ application?: string; /** Which key form on this page stores the result. */ key?: "youtube" | "reddit" | "github" | "instagram" }
/** Exact steps for each provider. Written from the providers' own pages as read on the dates in docs/integrations/activation.md. */
export const ACTIVATION: Record<string, Activation> = {
  rss: { url: null, cost: "Free", minutes: "0", steps: ["Nothing to do. Add or remove feeds in the channel's settings."], permissions: [] },
  hackernews: { url: null, cost: "Free", minutes: "0", steps: ["Nothing to do: the search API is public."], permissions: [] },
  arxiv: { url: null, cost: "Free", minutes: "0", steps: ["Nothing to do: the API is public."], permissions: [] },
  huggingface: { url: null, cost: "Free", minutes: "0", steps: ["Nothing to do: public model data needs no account."], permissions: [] },
  github: { url: "https://github.com/settings/personal-access-tokens/new", cost: "Free", minutes: "3", key: "github", permissions: ["None. Leave every permission at \"No access\": public data only."],
    steps: ["Sign in to GitHub and open Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token.", "Name it \"iGerald discovery\", choose an expiry date, Repository access: \"Public repositories\". Do not add any permission.", "Generate, copy the token (it starts with github_pat_) and paste it below.", "The app asks GitHub whether the token is valid before storing it encrypted."] },
  youtube: { url: "https://console.cloud.google.com/apis/library/youtube.googleapis.com", cost: "Free: 10,000 units a day; one search costs 100 units. The app makes at most 4 searches per cycle, 4 cycles a day (1,600 units).", minutes: "10", key: "youtube", permissions: ["YouTube Data API v3 (read-only, public data). No sign-in to a YouTube channel."],
    steps: ["Sign in to Google Cloud Console and create a project (for example \"iGerald\").", "Open APIs & Services → Library, find \"YouTube Data API v3\", press Enable.", "Open APIs & Services → Credentials → Create credentials → API key.", "Edit the key: under API restrictions choose \"Restrict key\" and tick only YouTube Data API v3.", "Copy the key and paste it below. The app asks YouTube whether the key works before storing it encrypted."] },
  reddit: { url: "https://www.redditinc.com/policies/data-api-terms", cost: "Not published. Reddit prices commercial use by agreement.", minutes: "Not in your hands: Reddit decides", key: "reddit", permissions: ["Read-only access to public posts of the communities listed in the channel's settings (application-only OAuth, no user sign-in)."],
    steps: ["Since 11 November 2025 Reddit approves every new API application before it can be used. Two trade publications report that Reddit stopped accepting new requests for public API access on 31 October 2026; this was not read on Reddit's own pages, so check there first.", "What remains for a commercial product is an agreement with Reddit. Only you can ask for one and accept its terms; the text below describes the use truthfully for that request.", "If you already hold an approved Reddit application, paste its client id and secret below. The app asks Reddit for a token before storing them encrypted.", "Until then Reddit is not read at all, and nothing is put in its place."],
    application: "Product: iGerald, a social media management tool. Use: read-only. Once every six hours the server reads the day's top posts (title, score, number of comments, link, the author's public name) of up to six public technology communities that the account owner lists: at most 7 requests per cycle and 28 a day. Purpose: to notice which questions people ask about AI tools, so that the owner can decide what to explain in his own educational posts. A post is treated as one person's account, never as a fact. We do not train any model on Reddit data, do not republish post text, and do not post, vote or message. Commercial use: yes. [Add before sending: how long you keep the data. The app does not delete old references by itself yet.]" },
  instagram: { url: "https://developers.facebook.com/apps/", cost: "Free. Meta's App Review asks for business verification.", minutes: "60 to prepare; Meta's review takes days to weeks", key: "instagram", permissions: ["Feature: Instagram Public Content Access", "Permission: instagram_basic", "An Instagram professional account connected to a Facebook Page you manage"],
    steps: ["In your Meta app (the one registered under Accounts → Set up Meta), add the product \"Instagram\" with Facebook Login.", "Complete Business Verification for the app's business in Meta Business settings.", "Open App Review → Permissions and features. Request \"Instagram Public Content Access\" and \"instagram_basic\" with the text prepared below and a screen recording of this page and of the Continuous channel's reference list.", "After approval, generate a long-lived user access token for your Instagram professional account and note the account's numeric id.", "Paste the token and the id below. The app asks Instagram for your list of searched hashtags, which only an approved app may read, before storing them encrypted.", "Add up to eight hashtags in the channel's settings. Meta allows 30 different hashtags in seven days; the app reads at most four per cycle."],
    application: "iGerald is a social media management tool used by the owner of an Instagram professional account. We request Instagram Public Content Access to use Hashtag Search (ig_hashtag_search and top_media) for hashtags that the account owner chooses, such as #localai. Use: to understand and manage the owner's audience and develop his content strategy, by showing him which public posts are popular under the hashtags of his own subject. The owner sees each post's caption, link, date, likes and comments in a private list inside the app. We do not download media, do not republish it, do not identify or profile the people who posted, and do not comment through the API. At most four hashtags are read every six hours, within the limit of 30 hashtags in seven days. [Add before sending: how long you keep the data and how a person asks for deletion. The app does not delete old references by itself yet.]" },
  tiktok_mcp: { url: null, cost: "—", minutes: "—", steps: ["Nothing to activate. No official TikTok MCP server for discovering public videos was found (searched 23 December 2026). TikTok's official server, TikTok for Business MCP, manages advertising and belongs with Ads, not with discovery."], permissions: [] },
  tiktok: { url: "https://developers.tiktok.com/products/research-api", cost: "—", minutes: "—", steps: ["Nothing to apply for: TikTok's Research Tools are for non-commercial research only and its terms forbid commercial use.", "If TikTok opens a discovery product to businesses, the adapter slot is here and will say so."], permissions: [] },
};

export interface IntegrationRow extends ProviderRow { integration: IntegrationState; activation: Activation | null; evidence: string | null }
export async function integrationsBoard(brandId: string): Promise<IntegrationRow[]> {
  return (await providerBoard(brandId)).map((r) => { const integration = integrationState(r);
    return { ...r, integration, activation: ACTIVATION[r.id] ?? null, evidence: integration === "verified_with_real_data" ? `${r.lastResults} results on ${r.lastSuccess!.toISOString().slice(0, 10)} (${r.runs} runs recorded)` : null }; });
}
