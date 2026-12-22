import { requireUser } from "@/lib/auth";
import { listCreativeJobs, listWorkers } from "@sm/core";
import { LocalComputer } from "@/components/LocalComputer";

export const dynamic = "force-dynamic";
export const metadata = { title: "Workers" };

export default async function ComputerPage() {
  const user = await requireUser();
  const [workers, jobs] = await Promise.all([listWorkers(user.id), listCreativeJobs(user.id)]);
  return (
    <main className="page">
      <h1>Workers</h1>
      <p className="muted" style={{ maxWidth: 680 }}>A worker films, narrates and analyses videos. Run one as a cloud container so it is always on; any other machine works too, and none has to be yours. It connects out to iGerald with its own token; nothing connects in to it. When it is off, jobs wait and the rest of iGerald works as usual.</p>
      <LocalComputer initial={JSON.parse(JSON.stringify({ workers, jobs }))} appUrl={process.env.PUBLIC_APP_URL ?? ""} />
    </main>
  );
}
