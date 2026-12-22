import { listCreativeJobs, listWorkers } from "@sm/core";
import { apiUser, handle, json } from "@/lib/api";

export const GET = handle(async () => {
  const user = await apiUser();
  return json({ jobs: await listCreativeJobs(user.id), workers: await listWorkers(user.id) });
});
