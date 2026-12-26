import { forgetAssistantToken } from "@sm/core";
import { json } from "@/lib/api";
import { oauthAnswer, readForm } from "@/lib/oauth";
export const POST = oauthAnswer(async (req) => { await forgetAssistantToken((await readForm(req)).fields.token); return json({}, { headers: { "cache-control": "no-store" } }); });
