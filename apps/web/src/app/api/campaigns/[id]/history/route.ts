import { campaignHistory } from "@sm/core";
import { apiUser, handle, json } from "@/lib/api";

/** The complete record of one campaign run, as a file: questions, answers, checks, production, spending and every action a person took. */
export const GET = handle(async (_req, { params }) => {
  const u = await apiUser(), id = (await params).id!;
  return json(await campaignHistory(u.id, id), { headers: { "content-disposition": `attachment; filename="campaign-${id}-history.json"` } });
});
