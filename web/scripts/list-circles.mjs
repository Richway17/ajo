import { Connection, PublicKey } from "@solana/web3.js";
const c = new Connection("https://api.devnet.solana.com");
const r = await c.getProgramAccounts(new PublicKey("8hEEwkRbT9gb5rTbFpBGtDk9nAyHnsv84N5PP3LMvKwr"), { dataSlice: { offset: 0, length: 0 } });
console.log(r.map(x=>x.pubkey.toBase58()).join("\n"));
