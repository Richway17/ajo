import { NextRequest, NextResponse } from "next/server";
import { Transaction } from "@solana/web3.js";
import { sponsorKeypair } from "@/lib/server-keys";
import { connection } from "@/lib/server-chain";
import { LIMITS, allow, inspect, lamportsFloor } from "@/lib/sponsor-guard";

export const dynamic = "force-dynamic";
const H = 3_600_000, D = 86_400_000;

export async function POST(req: NextRequest) {
  const sponsor = sponsorKeypair();
  if (!sponsor) return NextResponse.json({ error: "Fee sponsor is not configured" }, { status: 503 });
  let tx: Transaction;
  try { tx = Transaction.from(Buffer.from((await req.json()).tx, "base64")); } catch {
    return NextResponse.json({ error: "Invalid transaction" }, { status: 400 });
  }
  let info: { kind: string; user: string };
  try { info = inspect(tx, sponsor.publicKey); } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }
  const ip = (req.headers.get("x-forwarded-for") || "local").split(",")[0].trim();
  if (!allow(`ip:${ip}`, LIMITS.perIpHour, H) || !allow(`w:${info.user}`, LIMITS.perWalletHour, H))
    return NextResponse.json({ error: "Too many requests. Give it a few minutes." }, { status: 429 });
  if (info.kind === "create_circle" &&
      (!allow(`c:${info.user}`, LIMITS.createsPerWalletDay, D) || !allow("c:all", LIMITS.createsGlobalDay, D)))
    return NextResponse.json({ error: "Daily limit for new circles reached on this wallet." }, { status: 429 });
  if ((await connection.getBalance(sponsor.publicKey)) < lamportsFloor)
    return NextResponse.json({ error: "The fee sponsor is out of devnet SOL right now." }, { status: 503 });

  tx.partialSign(sponsor);
  try {
    // Preflight simulation runs first: a failing instruction is rejected before it costs the sponsor anything.
    const sig = await connection.sendRawTransaction(tx.serialize(), { preflightCommitment: "confirmed" });
    const res = await connection.confirmTransaction(
      { signature: sig, blockhash: tx.recentBlockhash!, lastValidBlockHeight: (await connection.getLatestBlockhash()).lastValidBlockHeight }, "confirmed"
    );
    if (res.value.err) return NextResponse.json({ error: "Transaction failed onchain", sig }, { status: 400 });
    return NextResponse.json({ sig, kind: info.kind });
  } catch (e) {
    const logs: string[] = (e as { logs?: string[] }).logs || [];
    const anchorMsg = logs.map((l) => l.match(/Error Message: (.*)$/)?.[1]).find(Boolean);
    return NextResponse.json({ error: anchorMsg || (e as Error).message.split("\n")[0] }, { status: 400 });
  }
}
