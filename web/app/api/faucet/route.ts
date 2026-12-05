import { NextRequest, NextResponse } from "next/server";
import { PublicKey } from "@solana/web3.js";
import { faucetKey } from "@/lib/server-keys";
import { mintTestUsdc } from "@/lib/server-chain";

export const dynamic = "force-dynamic";
const last = new Map<string, number>();
const COOLDOWN_MS = 10 * 60 * 1000;
const AMOUNT = 500 * 1_000_000; // 500 test USDC

export async function POST(req: NextRequest) {
  const faucet = faucetKey();
  if (!faucet) return NextResponse.json({ error: "Faucet is not configured" }, { status: 503 });
  let owner: PublicKey;
  try { owner = new PublicKey((await req.json()).wallet); } catch {
    return NextResponse.json({ error: "Invalid wallet address" }, { status: 400 });
  }
  const k = owner.toBase58();
  if (Date.now() - (last.get(k) || 0) < COOLDOWN_MS)
    return NextResponse.json({ error: "You already got test USDC. Try again in a few minutes." }, { status: 429 });
  last.set(k, Date.now());
  try {
    const sig = await mintTestUsdc(faucet, owner, AMOUNT);
    return NextResponse.json({ sig, amount: AMOUNT });
  } catch (e) {
    last.delete(k);
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
