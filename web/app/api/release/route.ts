import { NextRequest, NextResponse } from "next/server";
import { PublicKey } from "@solana/web3.js";
import { sponsorKeypair } from "@/lib/server-keys";
import { connection, programFor, sendWithSponsor } from "@/lib/server-chain";
import { payoutTx, toView } from "@/lib/ajo";
import { allow } from "@/lib/sponsor-guard";

export const dynamic = "force-dynamic";

/**
 * Moves a fully paid pot to the seat whose turn it is. Reads fresh state first and
 * does nothing (200, released:false) if the round isn't funded or someone already
 * released it, so open browser tabs never fire failing transactions.
 */
export async function POST(req: NextRequest) {
  const sponsor = sponsorKeypair();
  if (!sponsor) return NextResponse.json({ error: "Fee sponsor is not configured" }, { status: 503 });
  let circle: PublicKey;
  try { circle = new PublicKey((await req.json()).circle); } catch { return NextResponse.json({ error: "Invalid circle" }, { status: 400 }); }
  if (!allow(`rel:${circle.toBase58()}`, 30, 3_600_000)) return NextResponse.json({ released: false, reason: "rate" });
  const program = programFor(sponsor);
  const raw = await program.account.circle.fetchNullable(circle);
  if (!raw) return NextResponse.json({ error: "Circle not found" }, { status: 404 });
  const c = toView(circle, raw);
  if (c.status !== "active" || !c.paid.every(Boolean)) return NextResponse.json({ released: false });
  const round = c.currentRound;
  try {
    const sig = await sendWithSponsor(await payoutTx(program, circle, new PublicKey(c.members[round]), sponsor.publicKey), sponsor, []);
    return NextResponse.json({ released: true, round, sig });
  } catch {
    // Most likely another tab released it a moment earlier.
    const now = toView(circle, await program.account.circle.fetch(circle));
    return NextResponse.json({ released: now.currentRound > round || now.status === "completed", round });
  }
}
void connection;
