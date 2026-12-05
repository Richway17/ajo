import "server-only";
import fs from "node:fs";
import { Keypair } from "@solana/web3.js";

function load(envVar: string): Keypair | null {
  const raw = process.env[envVar];
  const path = process.env[envVar + "_PATH"];
  const json = raw || (path && fs.existsSync(path) ? fs.readFileSync(path, "utf8") : "");
  if (!json) return null;
  return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(json)));
}

/** Mint authority for the devnet test USDC. */
export const faucetKey = () => load("FAUCET_KEYPAIR");
/** Pays network fees and rent for Ajo instructions so members never need SOL. */
export const sponsorKeypair = () => load("SPONSOR_KEYPAIR");
/** Two server-run practice members so a single judge can run a whole circle. */
export const demoKeys = () => [load("DEMO_MEMBER_1"), load("DEMO_MEMBER_2")].filter(Boolean) as Keypair[];
