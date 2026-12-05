// Gasless checks against the live deployment with brand-new 0-SOL wallets, no browser wallet needed.
import anchor from "@coral-xyz/anchor";
import { Connection, Keypair, PublicKey, SystemProgram, Transaction } from "@solana/web3.js";
import { TOKEN_PROGRAM_ID, getAssociatedTokenAddressSync } from "@solana/spl-token";
import fs from "node:fs";
const idl = JSON.parse(fs.readFileSync(new URL("../lib/idl.json", import.meta.url)));
const { AnchorProvider, Program, BN, Wallet } = anchor;
const base = process.argv[2] || "https://ajo-richway2.vercel.app";
const rpc = new Connection("https://api.devnet.solana.com", "confirmed");
const SPONSOR = new PublicKey("7Wn5U4fCLukq3CkKzY9cNhnTMASmvJPuDcJvWo8rBieE");
const MINT = new PublicKey("A4gXHc8QvbC693YzUKUHQoYutQPfd3rR9RmcMzdVMhHu");
const program = new Program(idl, new AnchorProvider(rpc, new Wallet(Keypair.generate()), {}));
const pid = program.programId;
const post = (path, body) => fetch(base + path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).then(async (r) => ({ status: r.status, ...(await r.json()) }));
async function sponsored(tx, signer) {
  tx.feePayer = SPONSOR; tx.recentBlockhash = (await rpc.getLatestBlockhash()).blockhash;
  if (signer) tx.partialSign(signer);
  return post("/api/sponsor", { tx: tx.serialize({ requireAllSignatures: false }).toString("base64") });
}
const C = Keypair.generate(), D = Keypair.generate();
const id = Math.floor(Math.random() * 2 ** 40);
const circle = PublicKey.findProgramAddressSync([Buffer.from("circle"), C.publicKey.toBuffer(), new BN(id).toArrayLike(Buffer, "le", 8)], pid)[0];
const vault = PublicKey.findProgramAddressSync([Buffer.from("vault"), circle.toBuffer()], pid)[0];

let r = await sponsored(await program.methods.createCircle(new BN(id), "Surulere Market Ajo", new BN(25e6), new BN(120), 3, ["Kemi", "Bisi", ""])
  .accountsStrict({ payer: SPONSOR, creator: C.publicKey, circle, mint: MINT, vault, tokenProgram: TOKEN_PROGRAM_ID, systemProgram: SystemProgram.programId }).transaction(), C);
console.log("create (gasless):", r.status, r.sig || r.error);
r = await sponsored(await program.methods.joinCircle(1, "").accountsStrict({ member: D.publicKey, circle }).transaction(), D);
console.log("invite join seat 2 (gasless):", r.status, r.sig || r.error);
r = await post("/api/demo-members", { circle: circle.toBase58() });
console.log("practice member fills seat 3:", r.status, JSON.stringify(r.done || r.error));

// guard: a SOL transfer out of the sponsor must be refused
const evil = new Transaction().add(SystemProgram.transfer({ fromPubkey: SPONSOR, toPubkey: D.publicKey, lamports: 1e8 }));
r = await sponsored(evil, null);
console.log("guard vs transfer:", r.status, r.error);
// guard: sponsor smuggled in as the member of a join is refused
r = await sponsored(await program.methods.joinCircle(2, "x").accountsStrict({ member: SPONSOR, circle }).transaction(), null);
console.log("guard vs sponsor-as-member:", r.status, r.error);

r = await post("/api/faucet", { wallet: D.publicKey.toBase58() });
console.log("faucet:", r.status, r.sig ? "ok" : r.error);
const meta = await fetch(`${base}/api/actions/pay/${circle.toBase58()}`).then((x) => x.json());
console.log("blink GET:", meta.label, "|", meta.description);
const a = await post(`/api/actions/pay/${circle.toBase58()}`, { account: D.publicKey.toBase58() });
const tx = Transaction.from(Buffer.from(a.transaction, "base64"));
tx.partialSign(D);
const sig = await rpc.sendRawTransaction(tx.serialize());
await rpc.confirmTransaction(sig, "confirmed");
console.log("blink pay tx:", sig, "fee payer:", tx.feePayer.toBase58());
const og = await fetch(`${base}/pay/${circle.toBase58()}/opengraph-image`);
fs.writeFileSync("../screenshots/live-og.png", Buffer.from(await og.arrayBuffer()));
console.log("og:", og.status, og.headers.get("content-type"));
console.log("SOL after: creator", await rpc.getBalance(C.publicKey), "member", await rpc.getBalance(D.publicKey));
console.log("CIRCLE", circle.toBase58());
