import { z } from "zod";
import { discoverSchema, discoverYoutube, saveFoundVideo } from "@sm/core";
import { apiUser, handle, json, parseJson } from "@/lib/api";

/** Searches YouTube through its official API (free daily quota). Figures are returned as YouTube gives them. */
export const POST = handle(async (req) => {
  const user = await apiUser();
  return json(await discoverYoutube(user.id, await parseJson(req, discoverSchema)));
});
/** Keeps one found video as inspiration. */
export const PUT = handle(async (req) => {
  const user = await apiUser();
  const b = await parseJson(req, z.object({ brandId: z.string(), externalId: z.string() }));
  return json({ reference: { id: (await saveFoundVideo(user.id, b.brandId, b.externalId)).id } });
});
