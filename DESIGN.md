# Ajo: design decision note (5 Dec 2026)

**Name:** Ajo. It's the word most Nigerians already use for a rotating savings group; the tagline carries the pitch: "The savings circle nobody can run off with."

**Track: Consumer Apps (web, mobile-first).** Why not Seeker:
- Seeker requires a native Android build (Expo/Kotlin from `npx solana-mobile`), APK signing and an Android SDK on a box with no device; 9 solo days are better spent on a program and UX that work end to end.
- Judges in Consumer open a URL; Seeker judges must install an APK and run MWA. Every extra step is a place a demo dies.
- The Consumer lens ("could someone new to crypto use it without help?") fits an ajo exactly: the users are market traders and office thrift groups, not traders.
- Competition seen on X clusters around token-safety scanners, launchpad survival and trading tools. Nobody visible is doing savings or payments.
- The web app still registers Mobile Wallet Adapter, so it signs with Phantom/Solflare on an Android phone in Chrome.

**Program (Anchor 0.31, `programs/ajo`)**
- `Circle` PDA `["circle", creator, circle_id]`: mint, vault, name, contribution, round length, members (payout order, max 10), joined/paid bitmasks, per-member late counts, current round, status (Forming/Active/Completed/Dissolved), round_due, round_opened_at[], total_paid_out.
- Vault: SPL token account PDA `["vault", circle]`, authority = circle PDA. No human key can move it.
- `create_circle(id, name, amount, round_secs, members, names)` (names stored onchain, 1-16 chars each): creator must be a member; validates 2–10 unique members, 60 s–31 d rounds.
- `join_circle`: invited member accepts; last join starts round 1.
- `contribute`: member pays exactly the contribution once per round; paying after `round_due` is accepted and recorded as late.
- `release_payout`: anyone can call; only when every member has paid; pot goes only to `members[current_round]` (ATA created if needed).
- `dissolve`: if a round is still unfunded one full round-length after due, anyone may close it.
- `claim_refund`: after a dissolve, each member who paid into the unfinished round takes their own contribution back.
- Honest limit: it removes the collector risk, not the risk of a member who already collected and then stops paying. Late counts are public so groups can see it.

**CoinGecko endpoints (server-side proxy `/api/cg`, key in env only)**
- `/simple/price?ids=usd-coin,solana&vs_currencies=ngn,usd&include_24hr_change=true`: every amount in naira, plus the fee in naira.
- `/coins/usd-coin/market_chart?vs_currency=ngn&days=365|1095|1825&interval=daily`: Naira check replay (weekly payments saved as USDC vs kept as naira). 3y/5y unlock with the Analyst key.
- `/coins/usd-coin/market_chart/range?vs_currency=ngn&from&to`: prices each round of a real circle at the rate when it opened.
- Keyless public API now; set `COINGECKO_API_KEY` (pro-api, Analyst) later.

**Devnet test USDC:** a mint we create, 6 decimals, authority = server faucet. `/api/faucet` sends 500 test USDC (and 0.05 devnet SOL if the wallet is empty).

**How judges test it alone:** connect a devnet wallet → "Get 500 test USDC" → Start a circle, add the two practice members (Tunde, Ngozi; server-held devnet wallets that only ever sign for themselves) → choose 2-minute rounds → pay → "Let practice members pay" → Release the pot → watch round 2 open. Every step links to Solana Explorer.
