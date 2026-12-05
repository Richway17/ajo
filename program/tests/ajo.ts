import * as anchor from "@coral-xyz/anchor";
import { Program, BN } from "@coral-xyz/anchor";
import { Keypair, PublicKey, SystemProgram } from "@solana/web3.js";
import {
  createMint, getOrCreateAssociatedTokenAccount, mintTo, getAccount,
  getAssociatedTokenAddressSync, TOKEN_PROGRAM_ID, ASSOCIATED_TOKEN_PROGRAM_ID,
} from "@solana/spl-token";
import { expect } from "chai";
import { Ajo } from "../target/types/ajo";

const USDC = 1_000_000;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// Members never hold SOL here: the provider wallet acts as the fee sponsor and
// rent payer, which is how the app runs gasless on devnet.
describe("ajo: open-seat circles, sponsored fees", () => {
  const provider = anchor.AnchorProvider.env();
  anchor.setProvider(provider);
  const program = anchor.workspace.Ajo as Program<Ajo>;
  const conn = provider.connection;
  const sponsor = (provider.wallet as anchor.Wallet).payer;

  const ada = Keypair.generate(), bayo = Keypair.generate(), chi = Keypair.generate(), dele = Keypair.generate();
  let mint: PublicKey;
  const ata: Record<string, PublicKey> = {};

  const circlePda = (creator: PublicKey, id: number) =>
    PublicKey.findProgramAddressSync([Buffer.from("circle"), creator.toBuffer(), new BN(id).toArrayLike(Buffer, "le", 8)], program.programId)[0];
  const vaultPda = (c: PublicKey) => PublicKey.findProgramAddressSync([Buffer.from("vault"), c.toBuffer()], program.programId)[0];
  const bal = async (a: PublicKey) => Number((await getAccount(conn, a)).amount);
  async function expectErr(p: Promise<unknown>, code: string) {
    try { await p; } catch (e: any) { expect(String(e?.error?.errorCode?.code ?? e)).to.include(code); return; }
    throw new Error(`expected ${code}`);
  }

  const create = (creator: Keypair, id: number, seats: number, amount: number, secs: number, names: string[], name = "Oshodi Traders") =>
    program.methods.createCircle(new BN(id), name, new BN(amount), new BN(secs), seats, names)
      .accountsStrict({
        payer: sponsor.publicKey, creator: creator.publicKey, circle: circlePda(creator.publicKey, id), mint,
        vault: vaultPda(circlePda(creator.publicKey, id)), tokenProgram: TOKEN_PROGRAM_ID, systemProgram: SystemProgram.programId,
      }).signers([creator]).rpc();
  const join = (m: Keypair, circle: PublicKey, seat: number, name = "") =>
    program.methods.joinCircle(seat, name).accountsStrict({ member: m.publicKey, circle }).signers([m]).rpc();
  const contribute = (m: Keypair, circle: PublicKey) =>
    program.methods.contribute().accountsStrict({
      member: m.publicKey, circle, vault: vaultPda(circle), memberToken: ata[m.publicKey.toBase58()], tokenProgram: TOKEN_PROGRAM_ID,
    }).signers([m]).rpc();
  const payout = (circle: PublicKey, recipient: PublicKey) =>
    program.methods.releasePayout().accountsStrict({
      payer: sponsor.publicKey, circle, vault: vaultPda(circle), recipient, mint,
      recipientToken: getAssociatedTokenAddressSync(mint, recipient),
      tokenProgram: TOKEN_PROGRAM_ID, associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID, systemProgram: SystemProgram.programId,
    }).rpc();

  before(async () => {
    mint = await createMint(conn, sponsor, sponsor.publicKey, null, 6);
    for (const k of [ada, bayo, chi, dele]) {
      const a = await getOrCreateAssociatedTokenAccount(conn, sponsor, mint, k.publicKey);
      ata[k.publicKey.toBase58()] = a.address;
      await mintTo(conn, sponsor, mint, a.address, sponsor, 500 * USDC);
    }
  });

  it("members hold zero SOL", async () => {
    for (const k of [ada, bayo, chi]) expect(await conn.getBalance(k.publicKey)).to.equal(0);
  });

  it("rejects bad circles", async () => {
    await expectErr(create(ada, 99, 1, 10 * USDC, 60, ["Ada"]), "BadMemberCount");
    await expectErr(create(ada, 98, 3, 10 * USDC, 60, ["Ada", ""]), "BadMemberNames");
    await expectErr(create(ada, 97, 3, 10 * USDC, 60, ["", "", ""]), "BadMemberNames");
    await expectErr(create(ada, 96, 3, 10 * USDC, 5, ["Ada", "", ""]), "BadRoundLength");
    await expectErr(create(ada, 95, 3, 0, 60, ["Ada", "", ""]), "BadAmount");
  });

  let circle: PublicKey;
  it("opens 3 seats; members claim them from the link", async () => {
    await create(ada, 1, 3, 50 * USDC, 60, ["Ada", "Bayo", ""]);
    circle = circlePda(ada.publicKey, 1);
    let c = await program.account.circle.fetch(circle);
    expect(c.status).to.deep.equal({ forming: {} });
    expect(c.joinedMask).to.equal(1);
    await expectErr(join(chi, circle, 0, "Chi"), "SeatTaken");
    await expectErr(join(chi, circle, 7, "Chi"), "BadSeat");
    await expectErr(join(chi, circle, 2, ""), "BadMemberNames"); // unnamed seat needs a name
    await join(bayo, circle, 1);               // named seat keeps the creator's label
    await expectErr(join(bayo, circle, 2, "Again"), "AlreadyJoined");
    await join(chi, circle, 2, "Chi");
    c = await program.account.circle.fetch(circle);
    expect(c.status).to.deep.equal({ active: {} });
    expect(c.names).to.deep.equal(["Ada", "Bayo", "Chi"]);
    expect(c.members.map((m: PublicKey) => m.toBase58())).to.deep.equal([ada, bayo, chi].map((k) => k.publicKey.toBase58()));
    await expectErr(join(dele, circle, 0, "Late"), "NotForming");
  });

  it("runs all three rounds and pays each seat in order", async () => {
    const all = [ada, bayo, chi];
    const start = await Promise.all(all.map((k) => bal(ata[k.publicKey.toBase58()])));
    for (let r = 0; r < 3; r++) {
      await contribute(ada, circle);
      await expectErr(contribute(ada, circle), "AlreadyPaid");
      await contribute(bayo, circle);
      await expectErr(payout(circle, all[r].publicKey), "RoundNotFunded");
      await contribute(chi, circle);
      await expectErr(payout(circle, all[(r + 1) % 3].publicKey), "WrongRecipient");
      await payout(circle, all[r].publicKey);
      expect(await bal(vaultPda(circle))).to.equal(0);
    }
    const end = await Promise.all(all.map((k) => bal(ata[k.publicKey.toBase58()])));
    expect(end).to.deep.equal(start);
    const c = await program.account.circle.fetch(circle);
    expect(c.status).to.deep.equal({ completed: {} });
    expect(c.totalPaidOut.toNumber()).to.equal(450 * USDC);
    for (const k of all) expect(await conn.getBalance(k.publicKey)).to.equal(0);
  });

  it("flags a late payment and dissolves a stalled circle with refunds", async () => {
    await create(bayo, 2, 3, 20 * USDC, 60, ["Bayo", "", ""], "Late test");
    const c2 = circlePda(bayo.publicKey, 2);
    await join(ada, c2, 1, "Ada");
    await join(chi, c2, 2, "Chi");
    await contribute(bayo, c2);
    await expectErr(program.methods.dissolve().accountsStrict({ caller: sponsor.publicKey, circle: c2 }).rpc(), "GraceNotOver");
    await sleep(65_000);
    await contribute(ada, c2);
    const s = await program.account.circle.fetch(c2);
    expect(s.lateCounts[1]).to.equal(1);
    expect(s.lateCounts[0]).to.equal(0);
    await sleep(60_000);
    await program.methods.dissolve().accountsStrict({ caller: sponsor.publicKey, circle: c2 }).rpc();
    const refund = (m: Keypair) =>
      program.methods.claimRefund().accountsStrict({
        payer: sponsor.publicKey, member: m.publicKey, circle: c2, vault: vaultPda(c2), mint,
        memberToken: ata[m.publicKey.toBase58()], tokenProgram: TOKEN_PROGRAM_ID,
        associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID, systemProgram: SystemProgram.programId,
      }).signers([m]).rpc();
    const before = await bal(ata[ada.publicKey.toBase58()]);
    await refund(ada);
    await refund(bayo);
    await expectErr(refund(ada), "NothingToRefund");
    await expectErr(refund(chi), "NothingToRefund");
    expect(await bal(ata[ada.publicKey.toBase58()])).to.equal(before + 20 * USDC);
    expect(await bal(vaultPda(c2))).to.equal(0);
  });
});
