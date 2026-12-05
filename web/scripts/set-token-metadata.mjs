// Attaches Metaplex metadata to the existing Ajo test USDC mint (faucet is mint authority).
// Run after /tusdc.json and /tusdc.png are live: node scripts/set-token-metadata.mjs
import { createUmi } from "@metaplex-foundation/umi-bundle-defaults";
import { keypairIdentity, publicKey, percentAmount } from "@metaplex-foundation/umi";
import { createV1, findMetadataPda, mplTokenMetadata, safeFetchMetadata, TokenStandard, updateV1 } from "@metaplex-foundation/mpl-token-metadata";
import fs from "node:fs";
import os from "node:os";
const RPC = "https://api.devnet.solana.com";
const MINT = publicKey("A4gXHc8QvbC693YzUKUHQoYutQPfd3rR9RmcMzdVMhHu");
const URI = "https://ajo-richway2.vercel.app/tusdc.json";
const secret = Uint8Array.from(JSON.parse(fs.readFileSync((process.env.AJO_KEYS || os.homedir() + "/.config/ajo-keys") + "/faucet.json")));
const umi = (await import("@metaplex-foundation/umi-bundle-defaults")).createUmi(RPC).use(mplTokenMetadata());
const kp = umi.eddsa.createKeypairFromSecretKey(secret);
umi.use(keypairIdentity(kp));
const data = { name: "Ajo Test USDC", symbol: "tUSDC", uri: URI, sellerFeeBasisPoints: percentAmount(0) };
const existing = await safeFetchMetadata(umi, findMetadataPda(umi, { mint: MINT }));
if (existing) {
  const sig = await updateV1(umi, { mint: MINT, data: { ...data, creators: existing.creators, collection: existing.collection, uses: existing.uses }, isMutable: true }).sendAndConfirm(umi);
  console.log("updated", Buffer.from(sig.signature).toString("base64"), existing.publicKey);
} else {
  const sig = await createV1(umi, {
    mint: MINT, authority: umi.identity, payer: umi.identity, updateAuthority: umi.identity,
    ...data, tokenStandard: TokenStandard.Fungible, decimals: 6, isMutable: true, creators: null, collectionDetails: null, printSupply: null,
  }).sendAndConfirm(umi);
  console.log("created", Buffer.from(sig.signature).toString("base64"));
}
const meta = await safeFetchMetadata(umi, findMetadataPda(umi, { mint: MINT }));
console.log({ name: meta?.name, symbol: meta?.symbol, uri: meta?.uri, key: findMetadataPda(umi, { mint: MINT }) });
