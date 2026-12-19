import type { VideoRender } from "@sm/db";
import type { ClipState } from "@sm/core";

/** What the screen needs about a video: no provider addresses or prompts. */
export function publicRender(r: VideoRender) {
  const clips = (r.clips as unknown as ClipState[]).map((c) => ({ index: c.index, seconds: c.seconds, status: c.status, mediaId: c.mediaId ?? null, costUsd: c.costUsd ?? null, error: c.error ?? null }));
  return { id: r.id, ideaId: r.ideaId, model: r.model, resolution: r.resolution, audio: r.audio, status: r.status, estimateUsd: r.estimateUsd, costUsd: r.costUsd, mediaId: r.mediaId, error: r.error, createdAt: r.createdAt, finishedAt: r.finishedAt, clips };
}
export type PublicRender = ReturnType<typeof publicRender>;
