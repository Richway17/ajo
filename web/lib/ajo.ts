import { AnchorProvider, BN, Program } from "@coral-xyz/anchor";
import type { AnchorWallet } from "@solana/wallet-adapter-react";
import { ComputeBudgetProgram, Connection, Keypair, PublicKey, SystemProgram, Transaction } from "@solana/web3.js";
import { ASSOCIATED_TOKEN_PROGRAM_ID, TOKEN_PROGRAM_ID, getAssociatedTokenAddressSync } from "@solana/spl-token";
import idl from "./idl.json";
import type { Ajo } from "./ajo-types";
import { PROGRAM_ID, SPONSOR, USDC_MINT } from "./config";

export type Status = "forming" | "active" | "completed" | "dissolved";
export const EMPTY_SEAT = PublicKey.default.toBase58();

export interface CircleView {
  address: string;
  creator: string;
  mint: string;
  vault: string;
  circleId: number;
  name: string;
  contribution: number; // base units
  roundSecs: number;
  members: string[]; // seat order = payout order; EMPTY_SEAT while unclaimed
  names: string[];
  joined: boolean[];
  paid: boolean[];
  lateCounts: number[];
  currentRound: number;
  status: Status;
  createdAt: number;
  startedAt: number;
  roundDue: number;
  roundOpenedAt: number[];
  totalPaidOut: number;
}

const readOnlyWallet: AnchorWallet = {
  publicKey: Keypair.generate().publicKey,
  signTransaction: async (t) => t,
  signAllTransactions: async (t) => t,
};

export function getProgram(connection: Connection, wallet?: AnchorWallet | null) {
  const provider = new AnchorProvider(connection, wallet ?? readOnlyWallet, { commitment: "confirmed" });
  return new Program<Ajo>({ ...(idl as Ajo), address: PROGRAM_ID }, provider);
}

export const programId = () => new PublicKey(PROGRAM_ID);
export const usdcMint = () => new PublicKey(USDC_MINT);
export const sponsorKey = () => new PublicKey(SPONSOR);

export function circlePda(creator: PublicKey, id: BN | number) {
  return PublicKey.findProgramAddressSync(
    [Buffer.from("circle"), creator.toBuffer(), new BN(id).toArrayLike(Buffer, "le", 8)],
    programId()
  )[0];
}
export function vaultPda(circle: PublicKey) {
  return PublicKey.findProgramAddressSync([Buffer.from("vault"), circle.toBuffer()], programId())[0];
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function toView(address: PublicKey, a: any): CircleView {
  const n = a.members.length;
  const bits = (mask: number) => Array.from({ length: n }, (_, i) => (mask & (1 << i)) !== 0);
  return {
    address: address.toBase58(),
    creator: a.creator.toBase58(),
    mint: a.mint.toBase58(),
    vault: a.vault.toBase58(),
    circleId: a.circleId.toNumber(),
    name: a.name,
    contribution: a.contribution.toNumber(),
    roundSecs: a.roundSecs.toNumber(),
    members: a.members.map((m: PublicKey) => m.toBase58()),
    names: a.names as string[],
    joined: bits(a.joinedMask),
    paid: bits(a.paidMask),
    lateCounts: Array.from(a.lateCounts as number[]).slice(0, n),
    currentRound: a.currentRound,
    status: Object.keys(a.status)[0] as Status,
    createdAt: a.createdAt.toNumber(),
    startedAt: a.startedAt.toNumber(),
    roundDue: a.roundDue.toNumber(),
    roundOpenedAt: (a.roundOpenedAt as BN[]).slice(0, n).map((b) => b.toNumber()),
    totalPaidOut: a.totalPaidOut.toNumber(),
  };
}

export async function fetchCircle(connection: Connection, address: string) {
  const program = getProgram(connection);
  let pk: PublicKey;
  try { pk = new PublicKey(address); } catch { return null; }
  const a = await program.account.circle.fetchNullable(pk);
  return a ? toView(pk, a) : null;
}

export async function fetchAllCircles(connection: Connection) {
  const program = getProgram(connection);
  // Accounts written by the older layout fail to decode; skip them quietly.
  const disc = (idl as { accounts: { name: string; discriminator: number[] }[] }).accounts.find((x) => x.name === "Circle")!.discriminator;
  const raw = await connection.getProgramAccounts(programId(), {
    filters: [{ memcmp: { offset: 0, bytes: Buffer.from(disc).toString("base64"), encoding: "base64" } as never }],
  });
  const out: CircleView[] = [];
  for (const r of raw) {
    try { out.push(toView(r.pubkey, program.coder.accounts.decode("circle", r.account.data))); } catch { /* old layout */ }
  }
  return out.sort((a, b) => b.createdAt - a.createdAt);
}

export const nextCircleId = () => Math.floor(Math.random() * 2 ** 48); // unique PDA per creator, no counter account

// All builders return unsigned transactions. The sponsor (fee payer) co-signs on the server.
export async function createCircleTx(
  program: Program<Ajo>, creator: PublicKey, name: string, contribution: number, roundSecs: number, seats: number, names: string[], payer = sponsorKey()
) {
  const id = nextCircleId();
  const circle = circlePda(creator, id);
  const tx = await program.methods
    .createCircle(new BN(id), name, new BN(contribution), new BN(roundSecs), seats, names)
    .accountsStrict({
      payer, creator, circle, mint: usdcMint(), vault: vaultPda(circle),
      tokenProgram: TOKEN_PROGRAM_ID, systemProgram: SystemProgram.programId,
    })
    .transaction();
  return { tx, circle };
}

export const joinTx = (program: Program<Ajo>, member: PublicKey, circle: PublicKey, seat: number, name: string) =>
  program.methods.joinCircle(seat, name).accountsStrict({ member, circle }).transaction();

export const contributeTx = (program: Program<Ajo>, member: PublicKey, circle: PublicKey) =>
  program.methods.contribute().accountsStrict({
    member, circle, vault: vaultPda(circle),
    memberToken: getAssociatedTokenAddressSync(usdcMint(), member),
    tokenProgram: TOKEN_PROGRAM_ID,
  }).transaction();

export const payoutTx = (program: Program<Ajo>, circle: PublicKey, recipient: PublicKey, payer = sponsorKey()) =>
  program.methods.releasePayout().accountsStrict({
    payer, circle, vault: vaultPda(circle), recipient, mint: usdcMint(),
    recipientToken: getAssociatedTokenAddressSync(usdcMint(), recipient),
    tokenProgram: TOKEN_PROGRAM_ID, associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
    systemProgram: SystemProgram.programId,
  }).transaction();

export const dissolveTx = (program: Program<Ajo>, caller: PublicKey, circle: PublicKey) =>
  program.methods.dissolve().accountsStrict({ caller, circle }).transaction();

export const refundTx = (program: Program<Ajo>, member: PublicKey, circle: PublicKey, payer = sponsorKey()) =>
  program.methods.claimRefund().accountsStrict({
    payer, member, circle, vault: vaultPda(circle), mint: usdcMint(),
    memberToken: getAssociatedTokenAddressSync(usdcMint(), member),
    tokenProgram: TOKEN_PROGRAM_ID, associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID, systemProgram: SystemProgram.programId,
  }).transaction();

/**
 * Our own compute budget, set before the wallet sees the transaction, so wallets
 * leave it alone. The sponsor accepts these within its caps.
 */
export const CU_LIMIT = 200_000, CU_PRICE_MICROLAMPORTS = 1_000;
export function withBudget(tx: Transaction) {
  const has = tx.instructions.some((i) => i.programId.equals(ComputeBudgetProgram.programId));
  if (!has) tx.instructions.unshift(
    ComputeBudgetProgram.setComputeUnitLimit({ units: CU_LIMIT }),
    ComputeBudgetProgram.setComputeUnitPrice({ microLamports: CU_PRICE_MICROLAMPORTS }),
  );
  return tx;
}

/** Sign as the user, then hand to /api/sponsor which checks it, adds the fee payer signature and sends. */
export async function sendSponsored(
  connection: Connection, wallet: { signTransaction: <T extends Transaction>(t: T) => Promise<T> } | null, tx: Transaction
) {
  withBudget(tx);
  tx.feePayer = sponsorKey(); // set before the wallet signs, so the wallet shows the user pays no fee
  tx.recentBlockhash = (await connection.getLatestBlockhash("confirmed")).blockhash;
  const signed = wallet ? await wallet.signTransaction(tx) : tx;
  const r = await fetch("/api/sponsor", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ tx: signed.serialize({ requireAllSignatures: false }).toString("base64") }),
  });
  const d = await r.json();
  if (!r.ok) throw new Error(d.error || "Could not send the transaction");
  return d.sig as string;
}
