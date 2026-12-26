import { redirect } from "next/navigation";
import { prisma } from "@sm/db";
import { AppError, readConnectRequest, scopeLabels } from "@sm/core";
import { AuthShell } from "@/components/AuthShell";
import { ConnectAsk } from "@/components/ConnectAsk";
import { getSessionUser, requireUser } from "@/lib/auth";

export const dynamic = "force-dynamic";
export const metadata = { title: "Connect an assistant" };
const FIELDS = ["response_type", "client_id", "redirect_uri", "state", "scope", "code_challenge", "code_challenge_method", "resource"] as const;

/** Where the owner says yes or no to Claude or ChatGPT. Opened by the assistant itself. */
export default async function ConnectPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams, q = Object.fromEntries(FIELDS.flatMap((k) => (typeof sp[k] === "string" ? [[k, sp[k] as string]] : [])));
  if (!(await getSessionUser())) redirect(`/login?next=${encodeURIComponent(`/connect?${new URLSearchParams(q)}`)}`);
  const user = await requireUser();
  let r: Awaited<ReturnType<typeof readConnectRequest>>;
  try { r = await readConnectRequest(q); }
  catch (e) { if (!(e instanceof AppError)) throw e; return <AuthShell lang="en"><div className="card"><h1>This cannot be connected</h1><p className="lead">{e.message}</p><p><a href="/settings/assistant">Back to iGerald</a></p></div></AuthShell>; }
  const brands = await prisma.brand.findMany({ where: { ownerId: user.id, archivedAt: null }, orderBy: { createdAt: "asc" }, select: { id: true, name: true } });
  return <AuthShell lang="en"><ConnectAsk request={q} assistant={r.assistant} email={user.email} brands={brands} scopes={scopeLabels(r.scopes)} /></AuthShell>;
}
