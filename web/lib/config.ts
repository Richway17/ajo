export const RPC_URL = process.env.NEXT_PUBLIC_RPC_URL || "https://api.devnet.solana.com";
export const CLUSTER = process.env.NEXT_PUBLIC_CLUSTER || "devnet";
export const PROGRAM_ID = process.env.NEXT_PUBLIC_PROGRAM_ID || "8hEEwkRbT9gb5rTbFpBGtDk9nAyHnsv84N5PP3LMvKwr";
export const USDC_MINT = process.env.NEXT_PUBLIC_USDC_MINT || "";
/** Public key of the server wallet that pays network fees and rent, so members need no SOL. */
export const SPONSOR = process.env.NEXT_PUBLIC_SPONSOR || "";
export const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3100";
export const USDC_DECIMALS = 6;
export const MAX_SEATS = 10;
export const explorer = (kind: "address" | "tx", id: string) =>
  `https://explorer.solana.com/${kind}/${id}?cluster=${CLUSTER === "localnet" ? "custom&customUrl=http%3A%2F%2F127.0.0.1%3A8899" : CLUSTER}`;
