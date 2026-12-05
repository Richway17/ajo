import "server-only";
import { AnchorProvider, Program } from "@coral-xyz/anchor";
import { Connection, Keypair, VersionedTransaction, PublicKey, Transaction, sendAndConfirmTransaction } from "@solana/web3.js";
import { createAssociatedTokenAccountIdempotentInstruction, createMintToInstruction, getAssociatedTokenAddressSync } from "@solana/spl-token";
import idl from "./idl.json";
import { withBudget } from "./ajo";
import type { Ajo } from "./ajo-types";
import { PROGRAM_ID, RPC_URL, USDC_MINT } from "./config";

export const connection = new Connection(process.env.RPC_URL_SERVER || RPC_URL, "confirmed");

function keypairWallet(kp: Keypair) {
  const sign = <T extends Transaction | VersionedTransaction>(tx: T): T => {
    if (tx instanceof VersionedTransaction) tx.sign([kp]); else tx.partialSign(kp);
    return tx;
  };
  return {
    publicKey: kp.publicKey,
    signTransaction: async <T extends Transaction | VersionedTransaction>(tx: T) => sign(tx),
    signAllTransactions: async <T extends Transaction | VersionedTransaction>(txs: T[]) => txs.map(sign),
  };
}

export function programFor(kp: Keypair) {
  const provider = new AnchorProvider(connection, keypairWallet(kp), { commitment: "confirmed" });
  return new Program<Ajo>({ ...(idl as Ajo), address: PROGRAM_ID }, provider);
}

/** Mint test USDC to `owner`, creating their token account if needed (faucet pays the rent). */
export async function mintTestUsdc(faucet: Keypair, owner: PublicKey, amountBase: number) {
  const mint = new PublicKey(USDC_MINT);
  const ata = getAssociatedTokenAddressSync(mint, owner);
  const tx = new Transaction().add(
    createAssociatedTokenAccountIdempotentInstruction(faucet.publicKey, ata, owner, mint),
    createMintToInstruction(mint, ata, faucet.publicKey, amountBase)
  );
  return sendAndConfirmTransaction(connection, tx, [faucet], { commitment: "confirmed" });
}

/** Send a server-built transaction with the sponsor paying fees. */
export async function sendWithSponsor(tx: Transaction, sponsor: Keypair, signers: Keypair[]) {
  withBudget(tx);
  tx.feePayer = sponsor.publicKey;
  return sendAndConfirmTransaction(connection, tx, [sponsor, ...signers], { commitment: "confirmed" });
}
