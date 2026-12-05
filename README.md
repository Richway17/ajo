# Ajo

**An onchain savings circle (ajo, esusu, thrift) where nobody holds the pot, so nobody can run off with it.**

Built for the CoinGecko Long Tail Solana hackathon, Consumer Apps track.

- Live app: https://ajo-richway2.vercel.app (Solana devnet)
- Program: [`8hEEwkRbT9gb5rTbFpBGtDk9nAyHnsv84N5PP3LMvKwr`](https://explorer.solana.com/address/8hEEwkRbT9gb5rTbFpBGtDk9nAyHnsv84N5PP3LMvKwr?cluster=devnet) on devnet
- Test USDC mint (`tUSDC`): [`A4gXHc8QvbC693YzUKUHQoYutQPfd3rR9RmcMzdVMhHu`](https://explorer.solana.com/address/A4gXHc8QvbC693YzUKUHQoYutQPfd3rR9RmcMzdVMhHu?cluster=devnet)

| | |
|---|---|
| ![Home](screenshots/1-home-hero.png) | ![A circle mid-round](screenshots/3-circle-round-open.png) |
| ![After a payout](screenshots/4-circle-after-payout.png) | ![Pay link on a phone](screenshots/7-pay-link-mobile.png) |

## The problem

An ajo is a rotating savings group. A fixed number of people each put in the same amount every round, and one member takes the whole pot each round until everyone has had a turn. Millions of Nigerians save this way, usually through a collector who holds the money between rounds. When that collector disappears, or quietly spends the pot, the group has no recourse. Contributions are also made in naira, which has lost value against the dollar year after year, and the group has no good way to see what that costs them.

## What Ajo does

- **No collector.** Contributions go into a vault that only the circle's program-derived address (PDA) can sign for. The creator has no special power over it.
- **Automatic payout order.** Seat number is payout order. When every member has paid for the round, anyone can trigger the release, and the program sends the pot to the member whose turn it is. It cannot send it anywhere else.
- **No SOL needed.** A server-side fee sponsor pays network fees and account rent, so a member with only test USDC in their wallet can create, join and pay.
- **Invite and pay links.** The creator shares an invite link for seats and a pay link for the circle. The pay link is also a Solana Action (Blink), so the payment can be made straight from a link preview in wallets that support Actions.
- **Amounts in naira.** Every amount is shown in naira next to USDC, priced with CoinGecko. A Naira check replays the last 1, 3 or 5 years of USDC/NGN history to compare saving weekly in USDC with keeping the same payments as naira.

An honest limit: Ajo removes the risk of a collector running off with the pot. It does not remove the risk of a member who has already received their payout and then stops paying. Late payments are recorded onchain per member so the group can see who is reliable.

## Architecture

```mermaid
flowchart LR
  subgraph Client["Browser / phone"]
    UI["Next.js app<br/>wallet adapter + Mobile Wallet Adapter"]
  end
  subgraph Server["Next.js server routes (Vercel)"]
    SP["/api/sponsor<br/>validates, co-signs as fee payer"]
    CG["/api/cg<br/>CoinGecko proxy + cache"]
    BL["/api/actions/pay/:id<br/>Solana Action (Blink)"]
    FA["/api/faucet<br/>test USDC"]
    RL["/api/release<br/>pot release"]
    DM["/api/demo-members<br/>practice members"]
  end
  subgraph Chain["Solana devnet"]
    PR["Ajo program (Anchor)"]
    CI["Circle PDA<br/>seeds: circle, creator, id"]
    VA["Vault token account PDA<br/>seeds: vault, circle"]
  end
  CGAPI[("CoinGecko API<br/>Analyst plan")]

  UI -- "signed tx, no SOL in wallet" --> SP
  UI -- "rates, history" --> CG
  UI -- "blink / pay link" --> BL
  UI --> FA
  SP --> PR
  BL --> PR
  RL --> PR
  DM --> PR
  FA -. "mint tUSDC" .-> Chain
  PR --> CI
  PR --> VA
  CG --> CGAPI
```

## How Solana is used

- An Anchor program on devnet holds every circle's money in a program-owned vault (a PDA). No person, including the circle creator, can withdraw from it.
- Members connect a Solana wallet (Phantom or any Wallet Standard wallet) and sign each contribution themselves.
- When everyone has paid for the round, the program sends the full pot to the next seat in the payout order.
- A server-side sponsor wallet pays the network fees, so members never need to hold SOL. It only signs transactions that pass the guard rules in Sponsored fees below.
- Each circle has a pay link that also works as a Solana Action (Blink).

## Program instructions

Anchor 0.31, `program/programs/ajo/src/lib.rs`. The IDL is also stored onchain at `BjkMuuTSuKJ4B9ej4857XpKYWG2zEw44BbnpxniShGzb` (devnet), so Solana Explorer decodes the instructions.

| Instruction | Who can call it | What it does |
|---|---|---|
| `create_circle` | the creator, who must also be a member | Opens a circle with 2 to 10 unique members, a fixed contribution, and a round length from 60 seconds to 31 days. Member display names (1 to 16 characters) are stored onchain. Creates the vault PDA. |
| `join_circle` | an invited member | Claims a seat. The last join starts round 1. |
| `contribute` | a member | Pays exactly the contribution, once per round. A payment after the due time is accepted and recorded as late. |
| `release_payout` | anyone | Only when every member has paid. Sends the pot to `members[current_round]` (creating their token account if needed), then opens the next round or completes the circle. |
| `dissolve` | anyone | If a round is still unfunded one full round length after its due time, closes the circle. |
| `claim_refund` | a member | After a dissolve, each member who paid into the unfinished round takes their own contribution back. |

State: a `Circle` account (PDA `["circle", creator, circle_id]`) with the mint, vault, members in payout order, joined and paid bitmasks, per-member late counts, current round, status (Forming, Active, Completed, Dissolved), due time and total paid out. The vault is an SPL token account at `["vault", circle]` whose authority is the circle PDA.

## Sponsored fees

`/api/sponsor` receives a transaction already signed by the member, checks it, adds the sponsor signature as fee payer, and sends it. The guard in `web/lib/sponsor-guard.ts` only allows:

- exactly one instruction, and it must belong to the Ajo program;
- the sponsor key appearing only as the `payer` account of `create_circle`, `release_payout` or `claim_refund`, never as a member and never in a transfer;
- at most one compute-unit limit and one price instruction (wallets such as Phantom add these), capped so the priority fee stays at or below 100,000 lamports;
- per-IP, per-wallet and per-day limits, and a stop when the sponsor balance is low.

A failing instruction is rejected by preflight simulation before it costs the sponsor anything. `web/scripts/sponsor-regression.mjs` exercises these rules against a running deployment.

## How CoinGecko API is used

All CoinGecko calls run on the server in `web/lib/coingecko.ts`, behind `/api/cg`. The API key is read from `COINGECKO_API_KEY` and never reaches the browser. With a key the app uses `pro-api.coingecko.com` and the `x-cg-pro-api-key` header; without one it falls back to the public API and limits history to 365 days.

| Endpoint | Used for | Cache |
|---|---|---|
| `/simple/price?ids=usd-coin,solana&vs_currencies=ngn,usd&include_24hr_change=true&include_last_updated_at=true` | Every amount in naira, and the network fee in naira | 60 s |
| `/coins/usd-coin/market_chart?vs_currency=ngn&days=365\|1095\|1825&interval=daily` | The Naira check: 1, 3 and 5 year replay. 3 and 5 years need the Analyst plan. | 1 h |
| `/coins/usd-coin/market_chart/range?vs_currency=ngn&from=&to=` | Prices each round of a real circle at the USDC/NGN rate when the round opened | 5 min |

The production deployment runs on the Analyst plan: `/api/cg?kind=history` reports `plan=pro` and `maxDays=1825`.

## Run it yourself

Prerequisites: Node 20+, and for the program Rust, the Solana CLI and Anchor 0.31.

**Program tests (local validator)**

```bash
cd program
npm install
anchor test
```

**Web app**

```bash
cd web
npm install
cp .env.example .env.local   # fill in the values below
npm run dev                  # http://localhost:3100
```

`.env.local` needs the public program ID and mint (already in `.env.example`) plus server-only values:

| Variable | Purpose |
|---|---|
| `SPONSOR_KEYPAIR` or `SPONSOR_KEYPAIR_PATH` | Fee payer for sponsored transactions (a devnet keypair holding devnet SOL) |
| `FAUCET_KEYPAIR` or `FAUCET_KEYPAIR_PATH` | Mint authority of the test USDC |
| `DEMO_MEMBER_1`, `DEMO_MEMBER_2` (or `_PATH`) | The two practice members |
| `COINGECKO_API_KEY` | Optional. Unlocks 3 and 5 year history. |
| `COINGECKO_PLAN` | Optional. `pro` (default when a key exists), `demo`, or `public` |

`deploy-devnet.sh` deploys the program, funds the faucet and creates a new test mint from a folder of keypairs you point to with `AJO_KEYS`. No keypairs are stored in this repository.

**Regression checks against a running app**

```bash
node scripts/sponsor-regression.mjs http://localhost:3100
node scripts/live-check.mjs https://ajo-richway2.vercel.app
```

## Try it as a judge

1. Open the live app and connect a devnet wallet (Phantom or Solflare, set to devnet).
2. Choose **Get 500 test USDC**.
3. Start a circle, keep the two practice members (Tunde and Ngozi) and choose 2-minute rounds.
4. Pay your share, then choose **Let practice members pay**.
5. Release the pot and watch round 2 open.

Every step links to Solana Explorer. Your wallet never needs devnet SOL.

## Test results

Recorded 5 Dec 2026. Full log in [`test-results.txt`](test-results.txt).

- Program tests (`anchor test`, local validator): 5 passing. Members hold zero SOL; bad circles are rejected; seats are claimed from the link; three rounds run and pay each seat in order; a late payment is flagged and a stalled circle dissolves with refunds.
- Sponsor regression, local and against the live deployment: 9 of 9 pass, with member SOL balances at 0 afterwards.
- Browser end-to-end on devnet: practice circle, invite join from a second wallet with 0 SOL, pay link, Blink payment with the sponsor as fee payer.
- Live checks on devnet: gasless create, join, practice member, faucet and Blink pay confirmed; the guard refuses transfers and the sponsor as a member.

## Disclaimers

- Ajo runs on **Solana devnet only**. Nothing here is audited and it should not hold real funds.
- `tUSDC` is a test token created for this project. It has no value and cannot be redeemed for USDC. The faucet hands out 500 per request with a cooldown.
- The practice members, the fee sponsor and the faucet are server-held devnet wallets. They exist so one person can test a full circle alone.
- The Naira check compares exchange rates only. It leaves out bank interest and price inflation, and past rates do not predict future ones.

## Repository layout

```
program/      Anchor program and tests
web/          Next.js app, server routes, scripts
screenshots/  Images used in this README
DESIGN.md     Design notes and decisions
deploy-devnet.sh
test-results.txt
```

## License

MIT, see [LICENSE](LICENSE).
