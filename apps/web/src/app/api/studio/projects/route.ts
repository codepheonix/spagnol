import { createProjectSchema, createVideoProject, listProjects } from "@sm/core";
import { apiUser, handle, json, parseJson, HttpError } from "@/lib/api";

/** Video projects of a workspace with their variants (for progress). */
export const GET = handle(async (req) => {
  const user = await apiUser();
  const brandId = new URL(req.url).searchParams.get("brandId");
  if (!brandId) throw new HttpError(400, "brandId is required.", "bad_request");
  const projects = await listProjects(user.id, brandId);
  return json({ projects: projects.map((p) => ({ id: p.id, prompt: p.prompt, status: p.status, error: p.error, createdAt: p.createdAt, options: p.options, variants: p.variants.map((v) => ({ id: v.id, index: v.index, hook: v.hook, status: v.status, error: v.error, mediaId: v.mediaId, thumbnailMediaId: v.thumbnailMediaId })) })) });
});

/** Starts a project: the AI plans the variants (a small text cost on the AI-drafts key), the template engine renders them for free. */
export const POST = handle(async (req) => {
  const user = await apiUser();
  const project = await createVideoProject(user.id, await parseJson(req, createProjectSchema));
  return json({ project: { id: project.id, status: project.status } }, { status: 202 });
});
