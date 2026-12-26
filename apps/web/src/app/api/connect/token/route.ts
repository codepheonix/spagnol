import { assistantToken } from "@sm/core";
import { json } from "@/lib/api";
import { oauthAnswer, readForm } from "@/lib/oauth";
/** Exchanges the owner's yes for a key that lives an hour, and renews it. */
export const POST = oauthAnswer(async (req) => json(await assistantToken((await readForm(req)).fields), { headers: { "cache-control": "no-store", pragma: "no-cache" } }));
