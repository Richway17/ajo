#!/usr/bin/env bash
# One-shot devnet deploy once the deployer wallet holds devnet SOL (~2.2 SOL for the program, plus ~1 SOL for the faucet).
set -euo pipefail
export PATH="$HOME/.cargo/bin:$HOME/.local/bin:$HOME/.local/share/solana/install/active_release/bin:$PATH"
S=${AJO_KEYS:?set AJO_KEYS to a folder holding ajo-program.json, deployer.json and faucet.json}
cd "$(dirname "$0")/program"
cp "$S/ajo-program.json" target/deploy/ajo-keypair.json
solana program deploy target/deploy/ajo.so --program-id "$S/ajo-program.json" -k "$S/deployer.json" -u devnet
# Fund the faucet (also pays practice members' fees) with 1 SOL from the deployer.
solana transfer -k "$S/deployer.json" -u devnet --allow-unfunded-recipient "$(solana-keygen pubkey "$S/faucet.json")" 1
cd ../web
MINT=$(node scripts/setup-mint.mjs https://api.devnet.solana.com "$S/faucet.json" 2>/dev/null | tail -1)
echo "Test USDC mint: $MINT"
sed -i "s|^NEXT_PUBLIC_USDC_MINT=.*|NEXT_PUBLIC_USDC_MINT=$MINT|; s|^NEXT_PUBLIC_CLUSTER=.*|NEXT_PUBLIC_CLUSTER=devnet|; s|^NEXT_PUBLIC_RPC_URL=.*|NEXT_PUBLIC_RPC_URL=https://api.devnet.solana.com|" .env.local
