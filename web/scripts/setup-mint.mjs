// Creates the devnet (or localnet) test USDC mint, with the faucet key as mint authority.
// Usage: node scripts/setup-mint.mjs <rpc-url> <faucet-keypair-path>
import fs from "node:fs";
import { Connection, Keypair, LAMPORTS_PER_SOL } from "@solana/web3.js";
import { createMint } from "@solana/spl-token";

const [rpc, faucetPath] = process.argv.slice(2);
const conn = new Connection(rpc, "confirmed");
const faucet = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(fs.readFileSync(faucetPath, "utf8"))));
if (rpc.includes("127.0.0.1") || rpc.includes("localhost")) {
  const sig = await conn.requestAirdrop(faucet.publicKey, 100 * LAMPORTS_PER_SOL);
  await conn.confirmTransaction(sig, "confirmed");
}
const mint = await createMint(conn, faucet, faucet.publicKey, null, 6);
console.log(mint.toBase58());
