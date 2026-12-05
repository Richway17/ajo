import "server-only";
import { ComputeBudgetProgram, LAMPORTS_PER_SOL, PublicKey, Transaction, TransactionInstruction } from "@solana/web3.js";
import idl from "./idl.json";
import { PROGRAM_ID } from "./config";

/**
 * Rules for what the fee sponsor will co-sign. The sponsor only ever pays fees
 * and rent for a single Ajo instruction, and it may appear in that instruction
 * only as the `payer` account (index 0) of the three instructions that have one.
 * It can't be made to sign a transfer, a different program, or extra work.
 */
const IX = new Map<string, string>();
for (const ix of (idl as { instructions: { name: string; discriminator: number[] }[] }).instructions)
  IX.set(Buffer.from(ix.discriminator).toString("hex"), ix.name);
const PAYER_AT_0 = new Set(["create_circle", "release_payout", "claim_refund"]);

export const LIMITS = {
  perWalletHour: 40,
  createsPerWalletDay: 6,
  createsGlobalDay: 200,
  perIpHour: 120,
  minSponsorSol: 0.25,
};

/**
 * Wallets such as Phantom add their own compute-budget instructions. Those are
 * allowed, at most one limit and one price, capped so the priority fee the
 * sponsor pays stays tiny: price x limit <= MAX_PRIORITY_LAMPORTS.
 */
export const CU = { maxLimit: 1_400_000, maxPriorityLamports: 100_000 };
function checkComputeBudget(ixs: TransactionInstruction[]) {
  let limit: number | null = null, price: bigint | null = null;
  for (const ix of ixs) {
    const d = Buffer.from(ix.data);
    if (ix.keys.length) throw new Error("Unexpected compute budget accounts");
    if (d[0] === 2 && d.length === 5) { if (limit !== null) throw new Error("Duplicate compute limit"); limit = d.readUInt32LE(1); }
    else if (d[0] === 3 && d.length === 9) { if (price !== null) throw new Error("Duplicate compute price"); price = d.readBigUInt64LE(1); }
    else throw new Error("Unsupported compute budget instruction");
  }
  const lim = limit ?? 200_000;
  if (lim > CU.maxLimit) throw new Error("Compute limit too high");
  if (price !== null && (price * BigInt(lim)) / 1_000_000n > BigInt(CU.maxPriorityLamports)) throw new Error("Priority fee too high for a sponsored transaction");
}

export function inspect(tx: Transaction, sponsor: PublicKey): { kind: string; user: string } {
  if (!tx.feePayer?.equals(sponsor)) throw new Error("Fee payer must be the Ajo sponsor");
  const cb = tx.instructions.filter((i) => i.programId.equals(ComputeBudgetProgram.programId));
  const rest = tx.instructions.filter((i) => !i.programId.equals(ComputeBudgetProgram.programId));
  if (cb.length > 2) throw new Error("Too many compute budget instructions");
  checkComputeBudget(cb);
  if (rest.length !== 1) throw new Error("Exactly one Ajo instruction per sponsored transaction");
  const ix = rest[0];
  if (!ix.programId.equals(new PublicKey(PROGRAM_ID))) throw new Error("Only Ajo program instructions are sponsored");
  const kind = IX.get(Buffer.from(ix.data.subarray(0, 8)).toString("hex"));
  if (!kind) throw new Error("Unknown instruction");
  ix.keys.forEach((k, i) => {
    if (!k.pubkey.equals(sponsor)) return;
    if (!(i === 0 && PAYER_AT_0.has(kind))) throw new Error("Sponsor can only be the payer account");
  });
  // Releasing a funded pot is permissionless (the program checks the recipient), so it needs no member signature.
  if (kind === "release_payout") {
    if (tx.signatures.some((x) => !x.publicKey.equals(sponsor))) throw new Error("Unexpected signer");
    return { kind, user: ix.keys[1].pubkey.toBase58() };
  }
  // Everything else: exactly one member signer, already signed and valid.
  const users = ix.keys.filter((k) => k.isSigner && !k.pubkey.equals(sponsor)).map((k) => k.pubkey);
  if (users.length !== 1) throw new Error("Expected exactly one member signature");
  const sig = tx.signatures.find((x) => x.publicKey.equals(users[0]));
  if (!sig?.signature) throw new Error("Transaction is missing your signature");
  if (!tx.verifySignatures(false)) throw new Error("Bad signature");
  const user = users[0].toBase58();
  return { kind, user };
}

// In-memory counters. Per server instance, which is fine for a devnet demo;
// the sponsor balance floor below is the hard stop either way.
const hits = new Map<string, number[]>();
export function allow(key: string, max: number, windowMs: number) {
  const now = Date.now();
  const arr = (hits.get(key) || []).filter((t) => now - t < windowMs);
  if (arr.length >= max) { hits.set(key, arr); return false; }
  arr.push(now); hits.set(key, arr);
  return true;
}
export const lamportsFloor = LIMITS.minSponsorSol * LAMPORTS_PER_SOL;
