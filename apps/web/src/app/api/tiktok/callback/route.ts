import { NextResponse } from "next/server";
import { appUrl, completeTikTok } from "@sm/core";
import { getSessionUser } from "@/lib/auth";

/** TikTok's sign-in return. The single-use state names the workspace and the person who started it. */
export async function GET(req: Request) {
  const qp = Object.fromEntries(new URL(req.url).searchParams.entries());
  try { const user = await getSessionUser(), r = await completeTikTok(qp, user?.id ?? null); return NextResponse.redirect(`${appUrl()}/discover?tiktok=connected&tools=${r.tools}`); }
  catch (err) { return NextResponse.redirect(`${appUrl()}/discover?tiktok=error&error=${encodeURIComponent((err as Error).message.slice(0, 300))}`); }
}
