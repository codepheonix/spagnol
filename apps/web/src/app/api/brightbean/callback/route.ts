import { NextResponse } from "next/server";
import { appUrl, completeBrightBeanConnect } from "@sm/core";
import { getSessionUser } from "@/lib/auth";

/**
 * BrightBean's OAuth return. The single-use state names the workspace and the user who started
 * it; the browser finishing it must be signed in to iGerald as that same user.
 */
export async function GET(req: Request) {
  const qp = Object.fromEntries(new URL(req.url).searchParams.entries());
  try {
    const user = await getSessionUser();
    const r = await completeBrightBeanConnect(qp, user?.id ?? null);
    const q = new URLSearchParams({ brightbean: "connected", imported: String(r.imported), workspace: r.brandId });
    if (r.skipped.length) q.set("skipped", r.skipped.join(", ").slice(0, 300));
    return NextResponse.redirect(`${appUrl()}/connections?${q}`);
  } catch (err) {
    return NextResponse.redirect(`${appUrl()}/connections?brightbean=error&error=${encodeURIComponent((err as Error).message.slice(0, 300))}`);
  }
}
