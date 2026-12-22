import { forgetMemory } from "@sm/core";
import { apiUser, handle, json } from "@/lib/api";

export const DELETE = handle(async (_r, { params }) => { const u = await apiUser(); await forgetMemory(u.id, (await params).id!); return json({ ok: true }); });
