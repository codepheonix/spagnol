import Link from "next/link";
import { publishBoard } from "@sm/core";
import { requireBrand, requireUser } from "@/lib/auth";
import { PublishBoard } from "@/components/Flow";

export const dynamic = "force-dynamic";
export const metadata = { title: "Publish" };

export default async function PublishPage() {
  const user = await requireUser(), brand = await requireBrand(user), b = await publishBoard(user.id, brand.id);
  return (
    <main className="page">
      <h1>Publish — {brand.name}</h1>
      <ol className="row small muted" style={{ gap: 18, listStyle: "none", padding: 0, flexWrap: "wrap" }}><li>1. <Link href="/discover">Discover</Link></li><li>2. <Link href="/create">Generate</Link></li><li>3. <Link href="/edit">Edit</Link></li><li><b>4. Publish</b></li></ol>
      <p className="lead" style={{ maxWidth: 720 }}>Give each connected account the piece made for it, with its own date and time. A piece is shown as published only when the network returns its post; a piece is never sent twice.</p>
      <PublishBoard brandId={brand.id} zone={b.timezone} accounts={b.accounts} pieces={b.pieces} paused={b.paused} hold={b.hold} />
    </main>
  );
}
