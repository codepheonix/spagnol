import { listVideoModels } from "@sm/core";
import { apiUser, handle, json } from "@/lib/api";

/** OpenRouter's video models with their per-second prices (read live, cached for ten minutes). */
export const GET = handle(async () => {
  await apiUser();
  const models = (await listVideoModels()).filter((m) => !m.aspectRatios.length || m.aspectRatios.includes("9:16"));
  return json({ models });
});
