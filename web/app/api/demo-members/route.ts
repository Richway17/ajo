import { NextRequest, NextResponse } from "next/server";
import { PublicKey } from "@solana/web3.js";
import { demoKeys, faucetKey, sponsorKeypair } from "@/lib/server-keys";
import { connection, mintTestUsdc, programFor, sendWithSponsor } from "@/lib/server-chain";
import { contributeTx, joinTx, payoutTx, toView } from "@/lib/ajo";
import { DEMO_NAMES } from "@/lib/demo";

export const dynamic = "force-dynamic";

/**
 * Practice members (Tunde and Ngozi) take their turn: claim the next open seat
 * while the circle is forming, or pay if the round is open. They only sign for
 * themselves; the fee sponsor pays their fees like anyone else's.
 */
export async function POST(req: NextRequest) {
  const faucet = faucetKey(), sponsor = sponsorKeypair(), bots = demoKeys();
  if (!faucet || !sponsor || bots.length === 0) return NextResponse.json({ error: "Practice members are not configured" }, { status: 503 });
  let circle: PublicKey;
  try { circle = new PublicKey((await req.json()).circle); } catch {
    return NextResponse.json({ error: "Invalid circle" }, { status: 400 });
  }
  const done: string[] = [];
  try {
    for (let b = 0; b < bots.length; b++) {
      const bot = bots[b];
      const program = programFor(bot);
      const c = toView(circle, await program.account.circle.fetch(circle));
      const idx = c.members.indexOf(bot.publicKey.toBase58());
      if (c.status === "forming" && idx < 0) {
        const seat = c.joined.findIndex((j) => !j);
        if (seat < 0) continue;
        await sendWithSponsor(await joinTx(program, bot.publicKey, circle, seat, DEMO_NAMES[b]), sponsor, [bot]);
        done.push(`joined:${seat}`);
      } else if (c.status === "active" && idx >= 0 && !c.paid[idx]) {
        await mintTestUsdc(faucet, bot.publicKey, c.contribution);
        await sendWithSponsor(await contributeTx(program, bot.publicKey, circle), sponsor, [bot]);
        done.push(`paid:${idx}`);
      }
    }
    // If that filled the round, move the pot straight away.
    const c = toView(circle, await programFor(sponsor).account.circle.fetch(circle));
    if (c.status === "active" && c.paid.every(Boolean)) {
      const tx = await payoutTx(programFor(sponsor), circle, new PublicKey(c.members[c.currentRound]), sponsor.publicKey);
      await sendWithSponsor(tx, sponsor, []);
      done.push(`released:${c.currentRound}`);
    }
    return NextResponse.json({ done });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message.split("\n")[0], done }, { status: 500 });
  }
}
void connection;
