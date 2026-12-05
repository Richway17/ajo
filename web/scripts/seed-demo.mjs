// Seeds two healthy public demo circles (monthly and weekly rounds) through /api/sponsor.
// Creators are fresh wallets kept in $AJO_KEYS; demo members sign locally.
import anchor from "@coral-xyz/anchor";
import { ComputeBudgetProgram, Connection, Keypair, PublicKey, SystemProgram, Transaction } from "@solana/web3.js";
import { TOKEN_PROGRAM_ID, getAssociatedTokenAddressSync } from "@solana/spl-token";
import fs from "node:fs"; import os from "node:os";
const idl = JSON.parse(fs.readFileSync(new URL("../lib/idl.json", import.meta.url)));
const { AnchorProvider, Program, BN, Wallet } = anchor;
const base = process.argv[2] || "http://localhost:3100";
const dir = (process.env.AJO_KEYS || os.homedir() + "/.config/ajo-keys") + "/";
const key = (n) => { const p = dir + n + ".json"; if (!fs.existsSync(p)) fs.writeFileSync(p, JSON.stringify([...Keypair.generate().secretKey]), { mode: 0o600 }); return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(fs.readFileSync(p)))); };
const rpc = new Connection("https://api.devnet.solana.com", "confirmed");
const SPONSOR = new PublicKey("7Wn5U4fCLukq3CkKzY9cNhnTMASmvJPuDcJvWo8rBieE"), MINT = new PublicKey("A4gXHc8QvbC693YzUKUHQoYutQPfd3rR9RmcMzdVMhHu");
const program = new Program(idl, new AnchorProvider(rpc, new Wallet(Keypair.generate()), {}));
const post = (p, b) => fetch(base + p, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) }).then((r) => r.json());
async function send(t, signer) {
  const tx = new Transaction().add(ComputeBudgetProgram.setComputeUnitLimit({ units: 200_000 }), ComputeBudgetProgram.setComputeUnitPrice({ microLamports: 1000 }), ...t.instructions);
  tx.feePayer = SPONSOR; tx.recentBlockhash = (await rpc.getLatestBlockhash()).blockhash; tx.partialSign(signer);
  const r = await post("/api/sponsor", { tx: tx.serialize({ requireAllSignatures: false }).toString("base64") });
  if (!r.sig) throw new Error(JSON.stringify(r)); return r.sig;
}
const pda = (s) => PublicKey.findProgramAddressSync(s, program.programId)[0];
const d1 = key("demo1"), d2 = key("demo2");
async function seed(creatorKey, name, who, usdc, secs, seats, joins, pays) {
  const C = key(creatorKey), id = Date.now();
  const circle = pda([Buffer.from("circle"), C.publicKey.toBuffer(), new BN(id).toArrayLike(Buffer, "le", 8)]), vault = pda([Buffer.from("vault"), circle.toBuffer()]);
  await send(await program.methods.createCircle(new BN(id), name, new BN(usdc * 1e6), new BN(secs), seats, [who, ...Array(seats - 1).fill("")]).accountsStrict({ payer: SPONSOR, creator: C.publicKey, circle, mint: MINT, vault, tokenProgram: TOKEN_PROGRAM_ID, systemProgram: SystemProgram.programId }).transaction(), C);
  for (const [i, [kp, n]] of joins.entries()) await send(await program.methods.joinCircle(i + 1, n).accountsStrict({ member: kp.publicKey, circle }).transaction(), kp);
  for (const kp of pays) {
    const ata = getAssociatedTokenAddressSync(MINT, kp.publicKey);
    const bal = await rpc.getTokenAccountBalance(ata).then((b) => Number(b.value.amount)).catch(() => 0);
    if (bal < usdc * 1e6) { await post("/api/faucet", { wallet: kp.publicKey.toBase58() }); await new Promise((r) => setTimeout(r, 2500)); }
    await send(await program.methods.contribute().accountsStrict({ member: kp.publicKey, circle, vault, memberToken: ata, tokenProgram: TOKEN_PROGRAM_ID }).transaction(), kp);
  }
  console.log(name, circle.toBase58());
}
await seed("seed-creator-1", "Lekki Friends Ajo", "Adaeze", 20, 30 * 86400, 3, [[d1, "Tunde"], [d2, "Ngozi"]], [key("seed-creator-1"), d1]);
await seed("seed-creator-2", "Yaba Builders Ajo", "Kemi", 10, 7 * 86400, 5, [[d1, "Tunde"]], []);
