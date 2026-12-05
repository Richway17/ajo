"use client";
import Link from "next/link";
import { useWallet } from "@solana/wallet-adapter-react";
import { ArrowRight, BadgeCheck, Coins, Link2, LineChart, Lock, Plus, ShieldCheck, Zap } from "lucide-react";
import { pickCircles, useCircles, useRates, useUsdcBalance } from "@/lib/hooks";
import { FaucetButton } from "@/components/Faucet";
import { toUsdc, usd } from "@/lib/format";
import { CircleCard } from "@/components/CircleCard";
import { NairaCheck } from "@/components/NairaCheck";
import { VaultRing } from "@/components/VaultRing";
import { Reveal } from "@/components/ui";
import { CLUSTER } from "@/lib/config";

const STEPS = [
  { icon: Link2, title: "Share one link", body: "Pick the amount, the schedule and how many seats. Friends claim a seat from the invite." },
  { icon: Coins, title: "Everyone pays in", body: "Each round, every member sends their share to a vault that only the program controls." },
  { icon: Zap, title: "The pot moves", body: "Once the round is fully paid, the whole pot goes to that round's seat. No one holds it in between." },
  { icon: BadgeCheck, title: "Late is on record", body: "Pay after the deadline and it's marked against your seat for the whole circle to see." },
];

export default function Home() {
  const { publicKey } = useWallet();
  const rates = useRates();
  const circles = useCircles();
  const { bal } = useUsdcBalance();
  const me = publicKey?.toBase58();
  const { mine, live } = pickCircles(circles ?? [], me);

  return (
    <>
      <section className="hero">
        <div className="orb" style={{ width: 520, height: 520, left: -180, top: -120, background: "rgba(47,107,255,.16)" }} />
        <div className="wrap hero-grid">
          <Reveal>
            <span className="eyebrow"><span className="tag">New</span>Fees covered. Members need zero SOL.</span>
            <h1 style={{ marginTop: 22 }}>The ajo nobody<br />can run off with.</h1>
            <p className="lead" style={{ marginTop: 20 }}>
              Your thrift group, minus the collector. Contributions sit in a Solana vault and the pot goes straight to whoever&apos;s turn it is. Every amount is shown in naira.
            </p>
            <div className="row" style={{ marginTop: 30 }}>
              <Link href="/new" className="btn primary lg"><Plus size={19} />Start a circle</Link>
              <a href="#how" className="btn lg ghost">How it works<ArrowRight size={18} /></a>
            </div>
            {publicKey && (
              <div className="inset row between" style={{ marginTop: 22, maxWidth: 520 }}>
                <span className="small muted">Your test USDC <b className="num" style={{ color: "var(--text)", fontSize: 17, marginLeft: 6 }}>{bal === null ? "…" : usd(toUsdc(bal))}</b></span>
                <FaucetButton className={`btn sm ${bal !== null && bal < 50_000_000 ? "primary" : ""}`} />
              </div>
            )}
            <div className="trust">
              <span><Lock size={17} />Onchain vault</span>
              <span><Zap size={17} />Fees covered</span>
              <span><LineChart size={17} />Live naira by CoinGecko</span>
            </div>
          </Reveal>
          <Reveal delay={120}><VaultRing rate={rates?.usdcNgn} /></Reveal>
        </div>
      </section>

      {(mine.length > 0 || live.length > 0 || circles === null) && (
        <section className="section">
          <div className="wrap">
            {mine.length > 0 && (
              <>
                <div className="section-head"><h2>Your circles</h2><Link href="/new" className="btn sm"><Plus size={16} />New circle</Link></div>
                <div className="grid g3" style={{ marginBottom: 40 }}>
                  {mine.map((c, i) => <Reveal key={c.address} delay={i * 70}><CircleCard c={c} me={me} rate={rates?.usdcNgn} /></Reveal>)}
                </div>
              </>
            )}
            {circles === null ? (
              <div className="grid g3">{[0, 1, 2].map((i) => <div key={i} className="skel" style={{ height: 190, borderRadius: 22 }} />)}</div>
            ) : live.length > 0 && (
              <>
                <div className="section-head"><h2>Live on {CLUSTER}</h2></div>
                <div className="grid g3">
                  {live.map((c, i) => <Reveal key={c.address} delay={i * 70}><CircleCard c={c} me={me} rate={rates?.usdcNgn} /></Reveal>)}
                </div>
              </>
            )}
          </div>
        </section>
      )}

      <section className="section" id="how">
        <div className="wrap">
          <Reveal className="section-head"><div><div className="label">How a round works</div><h2 style={{ marginTop: 8 }}>Four steps, then it repeats.</h2></div></Reveal>
          <div className="steps">
            {STEPS.map((s, i) => (
              <Reveal key={s.title} delay={i * 80} className="card step">
                <div className="ic"><s.icon size={20} /></div>
                <h3>{s.title}</h3>
                <p>{s.body}</p>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      <section className="section">
        <div className="wrap split">
          <Reveal><NairaCheck amountUsdc={50} /></Reveal>
          <Reveal delay={100} className="stack" >
            <div className="card">
              <div className="label">Why put an ajo onchain</div>
              <h3 style={{ marginTop: 10 }}>Because the collector is the weak point.</h3>
              <div className="stack muted" style={{ marginTop: 12, gap: 10 }}>
                <p>Most thrift groups that go wrong don&apos;t fail on the maths. They fail when the person holding the money stops picking up calls.</p>
                <p>Here nobody holds it. The vault belongs to the program, the order is fixed when the circle is made, and anyone can check every payment on the explorer.</p>
              </div>
            </div>
            {!publicKey && (
              <div className="card">
                <div className="row" style={{ gap: 10 }}><ShieldCheck size={20} className="accent-t" /><h3>New to crypto?</h3></div>
                <p className="muted" style={{ marginTop: 10 }}>
                  Install Phantom or Solflare, switch it to devnet, and connect. You don&apos;t need SOL: Ajo pays the network fees, and the app gives you free test USDC to practise with.
                </p>
              </div>
            )}
          </Reveal>
        </div>
      </section>
    </>
  );
}
