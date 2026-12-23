import { z } from "zod";
import { AppError, MODEL_ROLES, autopilotOf, completeRouted, estimateUsd, priceList, priceOf, routeFor } from "@sm/core";
import { apiBrand, apiUser, handle, json, parseJson } from "@/lib/api";

const schema = z.object({ brandId: z.string().min(1), role: z.string().refine((r) => r in MODEL_ROLES, "Unknown job.") });

/**
 * One very short question to the model chosen for a job, through the same router as real work:
 * the owner's approval, the limits and the cost record all apply, so a test can never spend what was not allowed.
 * A model served by a worker answers through the job queue; that is said, not simulated.
 */
export const POST = handle(async (req) => {
  const u = await apiUser(), { brandId, role } = await parseJson(req, schema), b = await apiBrand(u, brandId), a = autopilotOf(b);
  let r; try { r = await routeFor(role, a, b.id); } catch (e) { if (e instanceof AppError) return json({ ok: false, state: e.code === "ai_not_configured" ? "credentials_required" : "not_allowed", why: e.message }); throw e; }
  if (r.provider === "local") return json({ ok: false, state: "worker", model: r.model, why: "This job uses a worker's own model. It answers when a worker is running; there is nothing to call from here." });
  const input = { system: "Reply with one word.", user: "Reply with the word: ready", maxTokens: 8, timeoutMs: 45_000 }, price = priceOf(r, await priceList()), estimate = price ? estimateUsd(price, input.system.length + input.user.length, input.maxTokens) : null, t = Date.now();
  try {
    const out = await completeRouted(b.id, { ...r, role: `test:${role}` }, a, input, `test:${role}`);
    return json({ ok: true, state: "connected", provider: out.provider, model: out.model, reply: out.text.slice(0, 80), ms: Date.now() - t, estimateUsd: estimate, costUsd: out.costUsd, fallback: out.tried.length > 1 ? out.tried.filter((x) => !x.ok).map((x) => `${x.provider} ${x.model}: ${x.why}`) : [] });
  } catch (e) { if (e instanceof AppError) return json({ ok: false, state: "failed", provider: r.provider, model: r.model, estimateUsd: estimate, why: e.message }); throw e; }
});
