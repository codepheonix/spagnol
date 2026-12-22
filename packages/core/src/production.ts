/**
 * The production router: which way of making a video fits a concept, what it needs, how long it takes and
 * what it costs. A method is offered as "ready" only when everything it needs is really in hand; a provider
 * in a list is not an integration. Times marked "measured" were timed on the test machine (2 processor cores,
 * no graphics card) and are named as such; everything else says it is an estimate or unknown.
 */
import { z } from "zod";

export const METHOD_IDS = ["motion_graphics", "uploaded_footage", "screen_recording", "stock_footage", "threejs", "blender_eevee", "blender_cycles", "ai_video", "image_to_video", "mixed_media"] as const;
export type MethodId = (typeof METHOD_IDS)[number];
export const TIERS = { economy: "Economy: only what costs nothing per video", balanced: "Balanced: the best free method, paid generation only for short inserts", premium: "Premium: the best-looking method available, within your limits", custom: "Custom: the method you name" } as const;
export type Tier = keyof typeof TIERS;
export const productionSchema = z.object({ tier: z.enum(Object.keys(TIERS) as [Tier, ...Tier[]]).default("economy"), method: z.enum(METHOD_IDS).optional() });

interface Method { label: string; quality: string; rank: number; paid: boolean; needs: string; built: "yes" | "partly" | "no"; note: string; time: string }
export const METHODS: Record<MethodId, Method> = {
  motion_graphics: { label: "Motion graphics", quality: "Clean animated scenes, type, diagrams and device mock-ups. Clear, not cinematic.", rank: 2, paid: false, needs: "nothing", built: "yes", note: "The template engine: every scene is drawn in a browser and filmed.", time: "Measured: 1.5 to 4 minutes for a 40-second video." },
  uploaded_footage: { label: "Your own footage", quality: "As good as the recordings: real screens, real products, real places.", rank: 4, paid: false, needs: "recordings in the Footage library that fit the subject", built: "yes", note: "Recordings are cut into the video inside a phone, a laptop or full screen.", time: "Measured: 2 to 4 minutes for a 40-second video." },
  screen_recording: { label: "Screen recording", quality: "The real application on screen, with zooms and notes.", rank: 4, paid: false, needs: "a screen recording uploaded to the Footage library; the app does not record screens by itself", built: "partly", note: "An uploaded recording is used like any other footage. Recorded terminal sessions can be replayed with notes, but no model writes that format yet.", time: "Same as your own footage." },
  stock_footage: { label: "Licensed stock footage", quality: "Professional clips of general subjects; rarely specific to a product.", rank: 3, paid: false, needs: "a free Pexels or Pixabay key saved in Settings", built: "partly", note: "Search and licence record are built. Never run with a real key.", time: "Not measured." },
  threejs: { label: "3D in the browser", quality: "A real 3D object that can be turned and changed. Simple lighting.", rank: 3, paid: false, needs: "a 3D model made for the browser", built: "partly", note: "Filmed without a graphics card. Only an internal test chair exists as a model; no model writes this format yet.", time: "Measured: about 6 minutes for a 32-second video." },
  blender_eevee: { label: "Blender, fast renderer (Eevee)", quality: "Good product pictures in seconds per frame.", rank: 4, paid: false, needs: "a 3D model and a worker with a graphics card", built: "no", note: "Needs a graphics card. See the benchmark record for what happened without one.", time: "Not measured: no machine with a graphics card was available." },
  blender_cycles: { label: "Blender, physically based renderer (Cycles)", quality: "The best pictures we can make: scanned materials, real light, depth of field.", rank: 5, paid: false, needs: "a 3D model, and hours of rendering or a larger worker", built: "partly", note: "Scripts exist for one product (a modular sofa). Rendering is started by hand, not by the app.", time: "Measured: about 5.6 minutes per full-size frame on 2 cores, so a 21-second video is about 59 hours there." },
  ai_video: { label: "AI video generation", quality: "Photographic moving pictures from a description; a few seconds per clip; details can be wrong.", rank: 4, paid: true, needs: "a video provider switched on with its key, and a spending limit above zero", built: "partly", note: "Estimate and approval before every clip are built (OpenRouter, Runway, Kling, Higgsfield adapters). No paid clip was ever generated, so none is verified.", time: "Not measured." },
  image_to_video: { label: "Image to video", quality: "One still picture brought to life for a few seconds.", rank: 3, paid: true, needs: "a video provider that accepts a picture, its key and a limit", built: "no", note: "Not built.", time: "Not measured." },
  mixed_media: { label: "Mixed media", quality: "Footage, motion graphics and generated inserts in one edit.", rank: 4, paid: false, needs: "at least your own footage; paid inserts only when a provider is on", built: "partly", note: "Footage and motion graphics already mix in one video. Generated inserts are not mixed in automatically.", time: "As the slowest method used." },
};

export interface Available { clips: number; stockKey: boolean; generators: Array<{ id: string; name: string }>; limitUsd: number; model3d: boolean; gpuWorker: boolean }
export type State = "ready" | "needs_asset" | "needs_provider" | "needs_budget" | "not_built";
export interface Proposal { method: MethodId; label: string; state: State; why: string; quality: string; time: string; costUsd: number | null; cost: string; needs: string; provider: string | null }

/** Every method, with whether it can run now for this workspace and why not. */
export function proposals(av: Available, seconds = 30): Proposal[] {
  return METHOD_IDS.map((id) => {
    const m = METHODS[id]; let state: State = "ready", why = "Everything it needs is in hand.", provider: string | null = null, costUsd: number | null = 0, cost = "No charge per video.";
    if (m.built === "no") { state = "not_built"; why = m.note; }
    else if (id === "uploaded_footage" || id === "screen_recording" || id === "mixed_media") { if (!av.clips) { state = "needs_asset"; why = "The Footage library is empty."; } }
    else if (id === "stock_footage") { if (!av.stockKey) { state = "needs_provider"; why = "No stock library key is saved."; } }
    else if (id === "threejs" || id === "blender_cycles") { if (!av.model3d) { state = "needs_asset"; why = "No 3D model of a product is in hand."; } else if (id === "blender_cycles") { state = "not_built"; why = "The app cannot start a Blender render yet; it is run by hand."; } else { state = "not_built"; why = "No model writes this format yet."; } }
    if (m.paid) {
      costUsd = null; cost = "Priced by the provider per second of video; the exact estimate is shown before each clip is approved.";
      if (m.built !== "no") { if (!av.generators.length) { state = "needs_provider"; why = "No video provider is switched on."; } else if (av.limitUsd <= 0) { state = "needs_budget"; why = "The spending limit for generated video is $0."; provider = av.generators[0]!.name; } else provider = av.generators[0]!.name; }
    }
    void seconds;
    return { method: id, label: m.label, state, why, quality: m.quality, time: m.time, costUsd, cost, needs: m.needs, provider };
  });
}

/**
 * The method for one piece. Economy and Balanced take the best free method that is ready; Premium takes the
 * best-looking ready method whatever it costs (still inside the limits); Custom takes the named method if it
 * is ready. A piece that was given recordings always uses them. The answer names the alternatives it passed over.
 */
export function chooseMethod(tier: Tier, av: Available, piece: { clips: number }, custom?: MethodId): { method: MethodId; tier: Tier; why: string; proposal: Proposal; alternatives: Proposal[] } {
  const all = proposals(av), ready = all.filter((p) => p.state === "ready"), by = (id: MethodId) => all.find((p) => p.method === id)!;
  let pick: Proposal, why: string;
  const wanted = custom ? by(custom) : null;
  if (tier === "custom" && wanted?.state === "ready") { pick = wanted; why = "You chose this method."; }
  else if (piece.clips > 0) { pick = by("uploaded_footage"); why = `${piece.clips} of your recordings fit this piece, and real footage beats drawn scenes.`; }
  else {
    const pool = ready.filter((p) => (tier === "premium" ? true : !METHODS[p.method].paid) && p.method !== "uploaded_footage" && p.method !== "screen_recording" && p.method !== "mixed_media");
    pick = pool.sort((a, b) => METHODS[b.method].rank - METHODS[a.method].rank)[0] ?? by("motion_graphics");
    why = tier === "custom" && wanted ? `You chose ${wanted.label}, which cannot run now (${wanted.why}) so the best method that can run was taken.` : `The best-looking method that can run now${tier === "premium" ? "" : " at no charge"}.`;
  }
  return { method: pick.method, tier, why, proposal: pick, alternatives: all.filter((p) => p.method !== pick.method) };
}
