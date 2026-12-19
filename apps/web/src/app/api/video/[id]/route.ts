import { getVideoRender } from "@sm/core";
import { apiUser, handle, json } from "@/lib/api";
import { publicRender } from "@/lib/video";

export const GET = handle(async (_req, { params }) => {
  const user = await apiUser();
  const { id } = await params;
  return json({ render: publicRender(await getVideoRender(user.id, id)) });
});
