// Regression for the Phantom bug: sponsored transactions that carry compute-budget
// instructions exactly like a wallet adds them must go through /api/sponsor, and
// abusive budgets must be refused. Uses fresh wallets with 0 SOL.
// Usage: node scripts/sponsor-regression.mjs <base-url>
import anchor from "@coral-xyz/anchor";
import { ComputeBudgetProgram, Connection, Keypair, PublicKey, SystemProgram, Transaction } from "@solana/web3.js";
import { TOKEN_PROGRAM_ID, getAssociatedTokenAddressSync } from "@solana/spl-token";
import fs from "node:fs";
const idl = JSON.parse(fs.readFileSync(new URL("../lib/idl.json", import.meta.url)));
const { AnchorProvider, Program, BN, Wallet } = anchor;
const base = process.argv[2] || "http://localhost:3100";
const rpc = new Connection("https://api.devnet.solana.com", "confirmed");
const SPONSOR = new PublicKey("7Wn5U4fCLukq3CkKzY9cNhnTMASmvJPuDcJvWo8rBieE");
const MINT = new PublicKey("A4gXHc8QvbC693YzUKUHQoYutQPfd3rR9RmcMzdVMhHu");
const program = new Program(idl, new AnchorProvider(rpc, new Wallet(Keypair.generate()), {}));
const post = (path, body) => fetch(base + path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).then(async (r) => ({ status: r.status, ...(await r.json()) }));
let fails = 0;
const expect = (name, r, status) => { const ok = r.status === status; if (!ok) fails++; console.log(`${ok ? "PASS" : "FAIL"}  ${name}: ${r.status} ${r.sig ? r.sig.slice(0, 16) + "…" : r.error || ""}`); };

// Phantom-style: wallet prepends its own limit + price to the instruction list, then signs.
const walletBudget = (limit, price) => [ComputeBudgetProgram.setComputeUnitLimit({ units: limit }), ComputeBudgetProgram.setComputeUnitPrice({ microLamports: price })];
async function send(ix, signer, budget = []) {
  const tx = new Transaction().add(...budget, ...ix.instructions);
  tx.feePayer = SPONSOR; tx.recentBlockhash = (await rpc.getLatestBlockhash()).blockhash;
  tx.partialSign(signer);
  return post("/api/sponsor", { tx: tx.serialize({ requireAllSignatures: false }).toString("base64") });
}
const C = Keypair.generate(), D = Keypair.generate(), E = Keypair.generate();
const circleOf = (creator, id) => PublicKey.findProgramAddressSync([Buffer.from("circle"), creator.toBuffer(), new BN(id).toArrayLike(Buffer, "le", 8)], program.programId)[0];
const vaultOf = (c) => PublicKey.findProgramAddressSync([Buffer.from("vault"), c.toBuffer()], program.programId)[0];
const createIx = (creator, id) => { const circle = circleOf(creator.publicKey, id); return program.methods.createCircle(new BN(id), "Regression Ajo", new BN(10e6), new BN(120), 3, ["Ada", "", ""]).accountsStrict({ payer: SPONSOR, creator: creator.publicKey, circle, mint: MINT, vault: vaultOf(circle), tokenProgram: TOKEN_PROGRAM_ID, systemProgram: SystemProgram.programId }).transaction(); };

const id = Math.floor(Math.random() * 2 ** 40), circle = circleOf(C.publicKey, id);
expect("create + wallet compute budget (Phantom style)", await send(await createIx(C, id), C, walletBudget(80_000, 50_000)), 200);
expect("join + wallet compute budget", await send(await program.methods.joinCircle(1, "Bayo").accountsStrict({ member: D.publicKey, circle }).transaction(), D, walletBudget(30_000, 100_000)), 200);
expect("join with no compute budget", await send(await program.methods.joinCircle(2, "Chi").accountsStrict({ member: E.publicKey, circle }).transaction(), E), 200);
await post("/api/faucet", { wallet: D.publicKey.toBase58() });
const contrib = await program.methods.contribute().accountsStrict({ member: D.publicKey, circle, vault: vaultOf(circle), memberToken: getAssociatedTokenAddressSync(MINT, D.publicKey), tokenProgram: TOKEN_PROGRAM_ID }).transaction();
expect("contribute + wallet compute budget", await send(contrib, D, walletBudget(60_000, 20_000)), 200);

// Blink path: server builds and pre-signs with its own budget; wallet only signs.
await post("/api/faucet", { wallet: C.publicKey.toBase58() });
const a = await post(`/api/actions/pay/${circle.toBase58()}`, { account: C.publicKey.toBase58() });
const btx = Transaction.from(Buffer.from(a.transaction, "base64"));
const hasBudget = btx.instructions.some((i) => i.programId.equals(ComputeBudgetProgram.programId));
btx.partialSign(C);
let bsig = "";
try { bsig = await rpc.sendRawTransaction(btx.serialize()); await rpc.confirmTransaction(bsig, "confirmed"); } catch (e) { bsig = ""; console.log(e.message); }
expect(`blink pay (budget pre-set: ${hasBudget}, fee payer sponsor: ${btx.feePayer.equals(SPONSOR)})`, { status: bsig && hasBudget ? 200 : 500, sig: bsig }, 200);

// Abuse cases must be refused.
const id2 = Math.floor(Math.random() * 2 ** 40);
expect("refuse huge priority fee", await send(await createIx(C, id2), C, walletBudget(200_000, 100_000_000)), 400);
expect("refuse duplicate budget ixs", await send(await createIx(C, id2), C, [...walletBudget(200_000, 1000), ComputeBudgetProgram.setComputeUnitPrice({ microLamports: 1 })]), 400);
expect("refuse two Ajo instructions", await send({ instructions: [...(await createIx(C, id2)).instructions, ...(await createIx(C, id2 + 1)).instructions] }, C), 400);
const steal = new Transaction().add(...walletBudget(1000, 1), SystemProgram.transfer({ fromPubkey: SPONSOR, toPubkey: C.publicKey, lamports: 1e8 }));
steal.feePayer = SPONSOR; steal.recentBlockhash = (await rpc.getLatestBlockhash()).blockhash;
expect("refuse SOL transfer from sponsor", await post("/api/sponsor", { tx: steal.serialize({ requireAllSignatures: false }).toString("base64") }), 400);
console.log("member SOL balances:", await rpc.getBalance(C.publicKey), await rpc.getBalance(D.publicKey), await rpc.getBalance(E.publicKey));
console.log(fails ? `${fails} FAILED` : "ALL PASSED");
process.exit(fails ? 1 : 0);
