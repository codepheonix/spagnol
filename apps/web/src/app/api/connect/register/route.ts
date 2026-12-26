import { OAuthError, registerAssistant } from "@sm/core";
import { json } from "@/lib/api";
import { oauthAnswer, readForm } from "@/lib/oauth";
/** An assistant introduces itself. It gets nothing by that: only the owner's yes on /connect gives access. */
export const POST = oauthAnswer(async (req) => { const f = await readForm(req); if (!f.json) throw new OAuthError("invalid_client_metadata", "JSON is needed."); return json(await registerAssistant(f.json), { status: 201, headers: { "cache-control": "no-store" } }); });
