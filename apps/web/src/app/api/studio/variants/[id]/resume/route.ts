import { resumeVariant } from "@sm/core";
import { apiUser, handle, json } from "@/lib/api";

export const maxDuration = 300;
export const POST = handle(async (_r, { params }) => { const u = await apiUser(); return json(await resumeVariant(u.id, (await params).id!)); });
