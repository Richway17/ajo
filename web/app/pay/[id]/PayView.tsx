"use client";
import Link from "next/link";
import { useState } from "react";
import { WalletLockHint, WalletNote, useSignWait } from "@/components/WalletHint";
import { PublicKey } from "@solana/web3.js";
import { useAnchorWallet, useConnection, useWallet } from "@solana/wallet-adapter-react";
import { ArrowRight, Check, Clock, Lock, Sparkles, Zap } from "lucide-react";
import { contributeTx, getProgram, sendSponsored } from "@/lib/ajo";
import { useCircle, useNow, useRates, useUsdcBalance } from "@/lib/hooks";
import { countdown, naira, rateTime, toUsdc, usd } from "@/lib/format";
import { Connect } from "@/components/Connect";
import { FaucetButton } from "@/components/Faucet";
import { Avatar, CountUp, useToast } from "@/components/ui";

export function PayView({ id }: { id: string }) {
  const { circle: c, reload } = useCircle(id);
  const { publicKey } = useWallet();
  const wallet = useAnchorWallet();
  const { connection } = useConnection();
  const rates = useRates();
  const now = useNow();
  const toast = useToast();
  const { bal, reload: reloadBal } = useUsdcBalance();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const sign = useSignWait();

  if (c === undefined) return <div className="wrap" style={{ maxWidth: 520, padding: "48px 20px" }}><div className="skel" style={{ height: 460, borderRadius: 22 }} /></div>;
  if (c === null) return <div className="wrap" style={{ maxWidth: 520, padding: "60px 20px" }}><h2>This pay link doesn&apos;t match a circle.</h2></div>;

  const n = c.members.length, each = toUsdc(c.contribution), rate = rates?.usdcNgn;
  const me = publicKey?.toBase58();
  const myIdx = me ? c.members.indexOf(me) : -1;
  const nameAt = (i: number) => c.names[i] || `Seat ${i + 1}`;
  const overdue = c.status === "active" && now > c.roundDue;
  const short_ = bal !== null && bal < c.contribution;

  async function pay() {
    const g = sign.start();
    setBusy(true); setErr("");
    try {
      const sig = await sendSponsored(connection, {
        signTransaction: async (t) => {
          const r = await wallet!.signTransaction(t);
          if (!sign.still(g)) throw new Error("cancelled");
          return r;
        },
      }, await contributeTx(getProgram(connection, wallet!), publicKey!, new PublicKey(c!.address)));
      if (!sign.still(g)) return;
      toast.ok(`Paid. Your ${usd(each)} is in the vault.`, sig);
      await reload(); reloadBal();
    } catch (e) {
      if (!sign.still(g)) return;
      const m = (e as Error).message.split("\n")[0];
      setErr(/cancelled/i.test(m) && !/reject|declin/i.test(m) ? "" : /reject|declin|cancel/i.test(m) ? "You cancelled in your wallet." : m);
    } finally { if (sign.still(g)) { setBusy(false); sign.finish(g); } }
  }
  function cancelSign() { sign.cancel(); setBusy(false); }

  let action: React.ReactNode;
  if (c.status !== "active") action = <p className="muted">{c.status === "forming" ? "This circle hasn't started yet. Payments open once every seat is claimed." : "This circle is no longer collecting payments."}</p>;
  else if (!publicKey) action = <Connect big label="Connect wallet to pay" />;
  else if (myIdx < 0) action = <p className="muted">This wallet isn&apos;t a member of {c.name}. Connect the wallet you joined with.</p>;
  else if (c.paid[myIdx]) action = <div className="banner" style={{ borderColor: "rgba(34,197,94,.4)", background: "var(--up-soft)" }}><Check size={20} style={{ color: "var(--up)" }} /><span>You&apos;ve paid for round {c.currentRound + 1}. Nothing more to do.</span></div>;
  else if (short_) action = <div className="stack"><p className="muted">You need {usd(each)} test USDC in this wallet.</p><FaucetButton className="btn primary lg block" onDone={reloadBal} /></div>;
  else action = <div className="stack"><button className="btn primary lg block" disabled={busy} onClick={pay}><Sparkles size={18} />{busy ? "Approve in your wallet…" : `Pay ${rate ? naira(each * rate) : usd(each)}`}</button><WalletNote /><WalletLockHint show={busy && sign.late} onCancel={cancelSign} onRetry={() => { cancelSign(); pay(); }} /></div>;

  return (
    <div className="wrap" style={{ maxWidth: 540, padding: "36px 20px 60px" }}>
      <div className="orb" style={{ width: 420, height: 420, left: "50%", top: 40, transform: "translateX(-50%)", background: "rgba(47,107,255,.22)" }} />
      <div className="card" style={{ padding: 28 }}>
        <div className="row between">
          <span className="label">Pay your share</span>
          {c.status === "active" && <span className={`pill ${overdue ? "down" : "blue"}`}><Clock size={14} />{overdue ? "Overdue" : `Due in ${countdown(c.roundDue, now)}`}</span>}
        </div>
        <h2 style={{ marginTop: 14 }}>{c.name}</h2>
        <p className="muted" style={{ marginTop: 4, fontWeight: 600 }}>Round {c.currentRound + 1} of {n}</p>
        <div style={{ fontSize: "clamp(44px,12vw,60px)", fontWeight: 800, letterSpacing: "-0.045em", marginTop: 22, lineHeight: 1 }}>
          <CountUp value={rate ? each * rate : each} format={(v) => (rate ? naira(v) : usd(v))} />
        </div>
        <div className="small muted num" style={{ marginTop: 6 }}>{usd(each)} USDC · 1 USDC = {rate ? naira(rate) : "…"}{rates ? ` · live rate ${rateTime(rates.updatedAt)}` : ""}</div>

        {c.status === "active" && (
          <div className="inset row" style={{ marginTop: 22, flexWrap: "nowrap" }}>
            <Avatar name={nameAt(c.currentRound)} seed={c.currentRound} />
            <div style={{ flex: 1 }}><div className="small dim">Pot when full goes to</div><b style={{ fontSize: 17 }}>{nameAt(c.currentRound)}</b></div>
            <b className="num">{rate ? naira(each * n * rate) : usd(each * n)}</b>
          </div>
        )}
        {c.status === "active" && (
          <div className="row" style={{ marginTop: 16, gap: 6 }}>
            {c.members.map((_, i) => (
              <span key={i} title={`${nameAt(i)}: ${c.paid[i] ? "paid" : "not yet"}`} style={{ opacity: c.paid[i] ? 1 : 0.35, position: "relative" }}>
                <Avatar name={nameAt(i)} seed={i} size={32} />
              </span>
            ))}
            <span className="small muted" style={{ marginLeft: 6 }}>{c.paid.filter(Boolean).length} of {n} paid</span>
          </div>
        )}

        <div style={{ marginTop: 24 }}>{action}</div>
        {err && <p className="err" style={{ marginTop: 12 }}>{err}</p>}
        <div className="row" style={{ marginTop: 18, gap: 18 }}>
          <span className="hint row" style={{ gap: 6 }}><Zap size={14} className="accent-t" />Fee covered</span>
          <span className="hint row" style={{ gap: 6 }}><Lock size={14} className="accent-t" />Goes to the circle vault</span>
        </div>
      </div>
      <Link href={`/c/${c.address}`} className="row small muted" style={{ justifyContent: "center", marginTop: 18, gap: 6 }}>See the full circle<ArrowRight size={15} /></Link>
    </div>
  );
}
