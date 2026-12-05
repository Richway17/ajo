import { NextRequest } from "next/server";
import { PublicKey } from "@solana/web3.js";
import { getAssociatedTokenAddressSync } from "@solana/spl-token";
import { ACTION_HEADERS, json } from "@/lib/actions";
import { payInfo } from "@/lib/server-circle";
import { contributeTx, getProgram, usdcMint, withBudget } from "@/lib/ajo";
import { connection } from "@/lib/server-chain";
import { sponsorKeypair } from "@/lib/server-keys";
import { LIMITS, allow, lamportsFloor } from "@/lib/sponsor-guard";
import { SITE_URL } from "@/lib/config";

export const dynamic = "force-dynamic";
const base = (req: NextRequest) => process.env.NEXT_PUBLIC_SITE_URL || req.nextUrl.origin || SITE_URL;

/** Blink metadata: what this pay link does, priced in naira. */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const p = await payInfo(id);
  const origin = base(req);
  if (!p) return json({ message: "Circle not found" }, 404);
  const active = p.c.status === "active";
  return json({
    type: "action",
    icon: `${origin}/pay/${id}/opengraph-image`,
    title: `Pay your share · ${p.c.name}`,
    description: active
      ? `Round ${p.round} of ${p.n}: ${p.eachNgn} (${p.each} USDC). The ${p.potNgn} pot goes to ${p.recipient}. Network fee covered by Ajo.`
      : "This circle isn't collecting payments right now.",
    label: `Pay ${p.eachNgn}`,
    disabled: !active,
    links: { actions: [{ type: "transaction", label: `Pay ${p.eachNgn}`, href: `/api/actions/pay/${id}` }] },
  });
}

export const OPTIONS = () => new Response(null, { headers: ACTION_HEADERS });

/** Build the contribute transaction for `account`, with the sponsor already signed as fee payer. */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let account: PublicKey;
  try { account = new PublicKey((await req.json()).account); } catch { return json({ message: "Invalid account" }, 400); }
  const p = await payInfo(id);
  if (!p) return json({ message: "Circle not found" }, 404);
  const { c } = p;
  const idx = c.members.indexOf(account.toBase58());
  if (c.status !== "active") return json({ message: "This circle isn't collecting payments right now." }, 400);
  if (idx < 0) return json({ message: "This wallet isn't a member of the circle." }, 400);
  if (c.paid[idx]) return json({ message: "You've already paid this round." }, 400);
  const bal = await connection.getTokenAccountBalance(getAssociatedTokenAddressSync(usdcMint(), account)).then((r) => Number(r.value.amount)).catch(() => 0);
  if (bal < c.contribution) return json({ message: `You need ${p.each} test USDC. Get some free on the Ajo site first.` }, 400);

  // Compute budget is set here so the wallet does not add its own after the sponsor has signed.
  const tx = withBudget(await contributeTx(getProgram(connection), account, new PublicKey(c.address)));
  const sponsor = sponsorKeypair();
  const ip = (req.headers.get("x-forwarded-for") || "local").split(",")[0].trim();
  const canSponsor = sponsor && (await connection.getBalance(sponsor.publicKey)) >= lamportsFloor
    && allow(`ip:${ip}`, LIMITS.perIpHour, 3_600_000) && allow(`w:${account.toBase58()}`, LIMITS.perWalletHour, 3_600_000);
  tx.feePayer = canSponsor ? sponsor!.publicKey : account;
  tx.recentBlockhash = (await connection.getLatestBlockhash("confirmed")).blockhash;
  if (canSponsor) tx.partialSign(sponsor!);
  return json({
    type: "transaction",
    transaction: tx.serialize({ requireAllSignatures: false }).toString("base64"),
    message: `Paid ${p.eachNgn} into ${c.name}. Thanks for keeping the circle moving.`,
  });
}
