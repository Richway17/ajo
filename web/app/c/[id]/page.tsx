"use client";
import { use, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { PublicKey, Transaction } from "@solana/web3.js";
import { useAnchorWallet, useConnection, useWallet } from "@solana/wallet-adapter-react";
import { ArrowLeft, Check, Clock, Copy, ExternalLink, Link2, Send, Sparkles, UserPlus, Users } from "lucide-react";
import { CircleView, contributeTx, dissolveTx, EMPTY_SEAT, getProgram, joinTx, refundTx, sendSponsored } from "@/lib/ajo";
import { refreshBalance, useCircle, useNow, useRates, useUsdcBalance } from "@/lib/hooks";
import { countdown, duration, naira, rateTime, short, toUsdc, usd } from "@/lib/format";
import { explorer } from "@/lib/config";
import { DEMO_MEMBERS } from "@/lib/demo";
import { Connect } from "@/components/Connect";
import { FaucetButton } from "@/components/Faucet";
import { CircleValue } from "@/components/CircleValue";
import { NairaCheck } from "@/components/NairaCheck";
import { Avatar, CountUp, ProgressRing, Reveal, StatusPill, useToast } from "@/components/ui";
import { WalletLockHint, WalletNote, useSignWait } from "@/components/WalletHint";

export default function CirclePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { circle: c, reload } = useCircle(id);
  if (c === undefined) return <Skeleton />;
  if (c === null) return (
    <div className="wrap" style={{ padding: "80px 24px" }}>
      <h2>Circle not found</h2>
      <p className="muted" style={{ marginTop: 10 }}>Check the link. Circles live on Solana devnet.</p>
      <Link href="/" className="btn" style={{ marginTop: 20 }}><ArrowLeft size={16} />All circles</Link>
    </div>
  );
  return <Circle c={c} reload={reload} />;
}

function Skeleton() {
  return (
    <div className="wrap" style={{ padding: "40px 24px" }}>
      <div className="skel" style={{ height: 44, width: 320 }} />
      <div className="split" style={{ marginTop: 28 }}>
        <div className="skel" style={{ height: 360, borderRadius: 22 }} />
        <div className="skel" style={{ height: 360, borderRadius: 22 }} />
      </div>
    </div>
  );
}

function Circle({ c, reload }: { c: CircleView; reload: () => Promise<unknown> }) {
  const { publicKey } = useWallet();
  const wallet = useAnchorWallet();
  const { connection } = useConnection();
  const toast = useToast();
  const rates = useRates();
  const now = useNow();
  const { bal } = useUsdcBalance();
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const [q, setQ] = useState<URLSearchParams | null>(null);
  const [copied, setCopied] = useState("");
  const sign = useSignWait();
  const lastRun = useRef<{ label: string; build: () => Promise<Transaction>; ok: string } | null>(null);
  useEffect(() => { setQ(new URLSearchParams(window.location.search)); }, []);

  const me = publicKey?.toBase58();
  const n = c.members.length;
  const myIdx = me ? c.members.indexOf(me) : -1;
  const each = toUsdc(c.contribution), pot = each * n;
  const rate = rates?.usdcNgn;
  const ng = (u: number) => (rate ? naira(u * rate) : usd(u));
  const nameAt = (i: number) => c.names[i] || (c.joined[i] ? short(c.members[i]) : `Seat ${i + 1}`);
  const joinedCount = c.joined.filter(Boolean).length;
  const paidCount = c.paid.filter(Boolean).length;
  const recipientIdx = c.status === "active" ? c.currentRound : -1;
  const funded = c.status === "active" && paidCount === n;
  const overdue = c.status === "active" && now > c.roundDue;
  const canDissolve = c.status === "active" && !funded && now > c.roundDue + c.roundSecs;
  const openSeats = c.joined.map((j, i) => (j ? -1 : i)).filter((i) => i >= 0);
  const demoAddrs = DEMO_MEMBERS.map((d) => d.address);
  const demoIn = c.members.filter((m) => demoAddrs.includes(m)).length;
  const demoCanAct =
    (c.status === "forming" && DEMO_MEMBERS.length > demoIn && openSeats.length > 0) ||
    (c.status === "active" && c.members.some((m, i) => demoAddrs.includes(m) && !c.paid[i]));
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const inviteUrl = `${origin}/c/${c.address}?invite=1`;
  const payUrl = `${origin}/pay/${c.address}`;

  const [seat, setSeat] = useState<number>(-1);
  const [myName, setMyName] = useState("");
  const chosen = seat >= 0 && openSeats.includes(seat) ? seat : openSeats[0] ?? -1;

  const copy = (what: string, text: string) => { navigator.clipboard?.writeText(text); setCopied(what); setTimeout(() => setCopied(""), 1800); };

  async function run(label: string, build: () => Promise<Transaction>, ok: string) {
    lastRun.current = { label, build, ok };
    const g = sign.start();
    setBusy(label); setErr("");
    try {
      const sig = await sendSponsored(connection, {
        signTransaction: async (t) => {
          const r = await wallet!.signTransaction(t);
          if (!sign.still(g)) throw new Error("cancelled");
          return r;
        },
      }, await build());
      if (!sign.still(g)) return;
      toast.ok(ok, sig);
      await reload(); refreshBalance();
    } catch (e) {
      if (!sign.still(g)) return;
      const m = (e as Error).message.split("\n")[0];
      setErr(/cancelled/i.test(m) && !/reject|declin/i.test(m) ? "" : /reject|declin|cancel/i.test(m) ? "You cancelled in your wallet." : m);
    } finally { if (sign.still(g)) { setBusy(""); sign.finish(g); } }
  }
  function cancelSign() { sign.cancel(); setBusy(""); }
  const program = () => getProgram(connection, wallet ?? null);
  const pk = new PublicKey(c.address);

  // When a round is fully paid, the server moves the pot. It re-reads the chain first, so this never fires a failing transaction.
  async function release(manual = false) {
    if (manual) { setBusy("release"); setErr(""); }
    const r = await fetch("/api/release", { method: "POST", body: JSON.stringify({ circle: c.address }) }).then((x) => x.json()).catch(() => ({}));
    if (r.released) toast.ok(`Pot sent to ${nameAt(r.round ?? c.currentRound)}`, r.sig);
    else if (manual && r.error) setErr(r.error);
    await reload(); refreshBalance();
    if (manual) setBusy("");
  }
  const autoRef = useRef("");
  useEffect(() => {
    const key = `${c.address}:${c.currentRound}`;
    if (!funded || autoRef.current === key) return;
    autoRef.current = key;
    release();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [funded, c.currentRound]);

  async function nudgeDemo(opts: { silent?: boolean } = {}) {
    if (!opts.silent) { setBusy("demo"); setErr(""); }
    const r = await fetch("/api/demo-members", { method: "POST", body: JSON.stringify({ circle: c.address }) }).then((x) => x.json()).catch(() => ({ error: "Network error" }));
    if (r.error) { if (!opts.silent) setErr(r.error); }
    else toast.ok(c.status === "forming" ? "Practice members took their seats" : "Practice members paid their share");
    await reload();
    if (!opts.silent) setBusy("");
  }

  // After a real member pays, practice wallets pay on their own a few seconds later.
  const autoPay = useRef("");
  useEffect(() => {
    const humanPaid = c.status === "active" && c.members.some((m, i) => c.paid[i] && !demoAddrs.includes(m));
    const unpaidDemo = c.status === "active" && c.members.some((m, i) => demoAddrs.includes(m) && !c.paid[i]);
    if (!humanPaid || !unpaidDemo) return;
    const key = `${c.address}:${c.currentRound}`;
    if (autoPay.current === key) return;
    autoPay.current = key;
    const t = setTimeout(() => nudgeDemo({ silent: true }), 4000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [c.status, c.currentRound, c.paid.join(","), c.members.join(",")]);

  // ---- the one action that matters for this wallet right now ----
  let action: React.ReactNode = null;
  let barAction: React.ReactNode = null;
  let joinForm = false; // seat picker + name must stay visible on phones too
  const Wait = ({ children }: { children: React.ReactNode }) => <p className="muted" style={{ fontWeight: 600 }}>{children}</p>;
  if (c.status === "forming") {
    if (!publicKey) { action = <Connect big label="Connect to claim a seat" />; barAction = action; }
    else if (myIdx >= 0) {
      action = (
        <div className="stack">
          <Wait>You&apos;re in seat {myIdx + 1}. {openSeats.length} {openSeats.length === 1 ? "seat is" : "seats are"} still open. The circle starts when the last one is claimed.</Wait>
          <button className="btn primary block" onClick={() => copy("invite", inviteUrl)}>{copied === "invite" ? <Check size={17} /> : <Link2 size={17} />}{copied === "invite" ? "Invite link copied" : "Copy invite link"}</button>
          {demoCanAct && <button className="btn block" disabled={!!busy} onClick={() => nudgeDemo()}><Users size={17} />{busy === "demo" ? "Joining…" : "Fill seats with practice members"}</button>}
        </div>
      );
      barAction = <button className="btn primary block lg" onClick={() => copy("invite", inviteUrl)}><Link2 size={18} />{copied === "invite" ? "Copied" : "Copy invite link"}</button>;
    } else {
      joinForm = true;
      const needsName = chosen >= 0 && !c.names[chosen];
      const join = () => {
        if (needsName && !myName.trim()) return setErr("Add your name for this seat.");
        run("join", () => joinTx(program(), publicKey, pk, chosen, needsName ? myName.trim() : ""), `You took seat ${chosen + 1}`);
      };
      action = (
        <div className="stack">
          <div className="field"><span>Pick your seat <span className="dim">(seat number = when you collect)</span></span>
            <div className="seg">{openSeats.map((i) => <button key={i} className={chosen === i ? "on" : ""} onClick={() => setSeat(i)}>#{i + 1}{c.names[i] ? ` ${c.names[i]}` : ""}</button>)}</div>
          </div>
          {needsName && <input className="input" placeholder="Your name" maxLength={16} value={myName} onChange={(e) => setMyName(e.target.value)} />}
          <div className="hide-mobile stack"><button className="btn primary lg block" disabled={!!busy} onClick={join}><UserPlus size={18} />{busy === "join" ? "Approve in your wallet…" : `Claim seat ${chosen + 1}`}</button>
          <WalletNote /></div>
        </div>
      );
      barAction = <button className="btn primary block lg" disabled={!!busy} onClick={join}><UserPlus size={18} />{busy === "join" ? "Approve in wallet…" : `Claim seat ${chosen + 1}`}</button>;
    }
  } else if (c.status === "active") {
    if (funded) {
      action = <button className="btn primary lg block" disabled={!!busy} onClick={() => release(true)}><Send size={18} />{busy === "release" ? "Sending the pot…" : `Send ${ng(pot)} to ${nameAt(c.currentRound)}`}</button>;
      barAction = action;
    } else if (!publicKey) { action = <Connect big />; barAction = action; }
    else if (myIdx >= 0 && !c.paid[myIdx]) {
      const short_ = bal !== null && bal < c.contribution;
      const pay = () => run("pay", () => contributeTx(program(), publicKey, pk), "Your share is in the vault");
      action = (
        <div className="stack">
          <button className="btn primary lg block" disabled={!!busy || short_} onClick={pay}><Sparkles size={18} />{busy === "pay" ? "Approve in your wallet…" : `Pay my ${ng(each)}`}</button>
          {short_ ? <div className="row between"><span className="small muted">You need {usd(each)} test USDC.</span><FaucetButton className="btn sm"  /></div>
            : <WalletNote />}
        </div>
      );
      barAction = short_ ? <FaucetButton className="btn primary block lg"  /> : <button className="btn primary block lg" disabled={!!busy} onClick={pay}><Sparkles size={18} />{busy === "pay" ? "Approve in wallet…" : `Pay my ${ng(each)}`}</button>;
    } else if (canDissolve) {
      action = <button className="btn block" disabled={!!busy} onClick={() => run("dissolve", () => dissolveTx(program(), publicKey, pk), "Circle closed. Anyone who paid this round can take it back.")}>Close the stalled circle</button>;
      barAction = action;
    } else {
      action = (
        <div className="stack">
          <Wait>{myIdx >= 0 ? "You've paid this round. " : ""}{demoCanAct ? "Practice members pay shortly after you — if they haven't, tap Ask practice members to pay. " : ""}Waiting on {n - paidCount} {n - paidCount === 1 ? "payment" : "payments"}. Send the pay link to whoever is left.</Wait>
          <button className="btn block" onClick={() => copy("pay", payUrl)}>{copied === "pay" ? <Check size={17} /> : <Send size={17} />}{copied === "pay" ? "Pay link copied" : "Copy pay-your-share link"}</button>
          {demoCanAct && <button className="btn block" disabled={!!busy} onClick={() => nudgeDemo()}><Users size={17} />{busy === "demo" ? "Paying…" : "Ask practice members to pay"}</button>}
        </div>
      );
      barAction = demoCanAct ? <button className="btn primary block lg" disabled={!!busy} onClick={() => nudgeDemo()}><Users size={18} />{busy === "demo" ? "Paying…" : "Ask practice members to pay"}</button>
        : <button className="btn primary block lg" onClick={() => copy("pay", payUrl)}><Send size={18} />{copied === "pay" ? "Copied" : "Copy pay link"}</button>;
    }
  } else if (c.status === "dissolved" && publicKey && myIdx >= 0 && c.paid[myIdx]) {
    action = <button className="btn primary lg block" disabled={!!busy} onClick={() => run("refund", () => refundTx(program(), publicKey, pk), "Your share is back in your wallet")}>Take back my {ng(each)}</button>;
    barAction = action;
  } else if (c.status === "completed") {
    action = <Wait>Every seat has collected. {ng(toUsdc(c.totalPaidOut))} paid out in total, straight from the vault.</Wait>;
  } else action = <Wait>This circle was closed after a missed round.</Wait>;

  const ringValue = c.status === "forming" ? joinedCount / n : c.status === "active" ? paidCount / n : 1;

  return (
    <div className={`wrap ${barAction ? "has-bar" : ""}`} style={{ padding: "32px 24px 40px" }}>
      <Link href="/" className="row small muted" style={{ gap: 6 }}><ArrowLeft size={16} />All circles</Link>
      <div className="row between" style={{ marginTop: 14, alignItems: "flex-end" }}>
        <div>
          <div className="row"><h1 style={{ fontSize: "clamp(30px,5vw,46px)" }}>{c.name}</h1><StatusPill c={c} /></div>
          <p className="muted" style={{ marginTop: 8, fontWeight: 600 }}>
            <span className="num">{n}</span> seats · <span className="num">{usd(each)}</span> each <span className="num">({ng(each)})</span> · {duration(c.roundSecs)}
          </p>
        </div>
        <div className="row" style={{ gap: 8 }}>
          {c.status === "forming" && <button className="btn sm" onClick={() => copy("invite", inviteUrl)}>{copied === "invite" ? <Check size={15} /> : <Link2 size={15} />}Invite link</button>}
          {c.status === "active" && <button className="btn sm" onClick={() => copy("pay", payUrl)}>{copied === "pay" ? <Check size={15} /> : <Copy size={15} />}Pay link</button>}
          <a className="btn sm" href={explorer("address", c.address)} target="_blank" rel="noreferrer"><ExternalLink size={15} />Explorer</a>
        </div>
      </div>

      {q?.has("invite") && c.status === "forming" && myIdx < 0 && (
        <div className="banner" style={{ marginTop: 20 }}><UserPlus size={20} /><span>You&apos;ve been invited to <b>{c.name}</b>. Pick an open seat and claim it with your wallet. You don&apos;t need any SOL.</span></div>
      )}

      <div className="split" style={{ marginTop: 26 }}>
        <div className="stack" style={{ gap: 20 }}>
          <Reveal className="card">
            <div className="row potrow" style={{ gap: 28, alignItems: "center" }}>
              <ProgressRing value={ringValue}>
                <div>
                  <div className="num pr-num" style={{ fontSize: 30, fontWeight: 800 }}>{c.status === "forming" ? joinedCount : c.status === "active" ? paidCount : n}<span className="dim" style={{ fontSize: 20 }}>/{n}</span></div>
                  <div className="small dim">{c.status === "forming" ? "seats taken" : c.status === "active" ? "paid in" : "rounds done"}</div>
                </div>
              </ProgressRing>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="label">{c.status === "active" ? `Round ${c.currentRound + 1} · pot when full` : "Pot when full"}</div>
                <div className="potnum" style={{ fontSize: "clamp(36px,5vw,50px)", fontWeight: 800, letterSpacing: "-0.04em", lineHeight: 1.1, marginTop: 6 }}>
                  <CountUp value={rate ? pot * rate : pot} format={(v) => (rate ? naira(v) : usd(v))} />
                </div>
                <div className="small muted num">{usd(pot)} USDC{c.status === "active" ? <> · paid in <b style={{ color: "var(--text)" }}>{usd(each * paidCount)}</b> of {usd(pot)}</> : ""}</div>
                {c.status === "active" && (
                  <div className="row" style={{ marginTop: 14, gap: 10 }}>
                    <span className="pill blue"><Avatar name={nameAt(recipientIdx)} seed={recipientIdx} size={20} />Goes to {nameAt(recipientIdx)}{recipientIdx === myIdx ? " (you)" : ""}</span>
                    <span className={`pill ${overdue ? "down" : ""}`}><Clock size={14} />{overdue ? "Overdue" : `Due in ${countdown(c.roundDue, now)}`}</span>
                  </div>
                )}
              </div>
            </div>
            <div className={`desk-action ${joinForm ? "show-mobile" : ""}`} style={{ marginTop: 22 }}>
              {action}
              {["refund", "dissolve"].includes(busy) && <WalletNote />}
              <WalletLockHint show={sign.late && ["join", "pay", "refund", "dissolve"].includes(busy)} onCancel={cancelSign} onRetry={() => { const last = lastRun.current; cancelSign(); if (last) run(last.label, last.build, last.ok); }} />
            </div>
            {publicKey && myIdx >= 0 && (c.status === "active" || c.status === "forming") && bal !== null && bal < c.contribution && !(c.status === "active" && !c.paid[myIdx]) && (
              <div className="inset row between" style={{ marginTop: 14 }}>
                <span className="small muted">Your test USDC: <b className="num" style={{ color: "var(--text)" }}>{usd(toUsdc(bal))}</b>. You&apos;ll need {usd(each)} each round.</span>
                <FaucetButton className="btn sm primary" />
              </div>
            )}
            {err && <p className="err" style={{ marginTop: 12 }}>{err}</p>}
          </Reveal>

          <Reveal className="card" delay={60}>
            <div className="card-head"><h3>Payout order</h3><span className="small dim">fixed when the circle was made</span></div>
            <div className="timeline">
              {c.members.map((_, i) => {
                const done = c.status === "completed" || (c.status === "active" && i < c.currentRound) || (c.status === "dissolved" && i < c.currentRound);
                const nowR = c.status === "active" && i === c.currentRound;
                return <div key={i} className={`tl ${done ? "done" : nowR ? "now" : ""}`}><span className="k">{done ? "Paid out" : nowR ? "Now" : `Round ${i + 1}`}</span><b>{nameAt(i)}</b></div>;
              })}
            </div>
          </Reveal>

          <Reveal className="card" delay={100}>
            <div className="card-head"><h3>Members</h3><span className="small dim num">{joinedCount} of {n} seats</span></div>
            {c.members.map((m, i) => {
              const empty = m === EMPTY_SEAT;
              const demo = demoAddrs.includes(m);
              let pill = <span className="pill">Joined</span>;
              if (empty) pill = <span className="pill blue">Open</span>;
              else if (c.status === "active") pill = c.paid[i] ? <span className="pill up"><Check size={13} />Paid</span> : overdue ? <span className="pill down">Overdue</span> : <span className="pill">Waiting</span>;
              return (
                <div key={i} className="member">
                  <span className="seatno num">#{i + 1}</span>
                  <Avatar name={nameAt(i)} seed={i} empty={empty} />
                  <div className="who">
                    <b>{empty ? (c.names[i] ? `${c.names[i]} (not joined)` : "Open seat") : nameAt(i)}{m === me ? " · you" : ""}</b>
                    <span className="num">{empty ? "Claim it from the invite link" : <>{short(m)}{demo ? " · practice member" : ""}{c.lateCounts[i] ? ` · late ${c.lateCounts[i]}×` : ""}</>}</span>
                  </div>
                  {pill}
                </div>
              );
            })}
          </Reveal>
        </div>

        <div className="stack" style={{ gap: 20 }}>
          <Reveal className="card" delay={80}>
            <div className="card-head"><h3>In naira</h3><span className="pill"><i className="live-dot" />{rates ? `Live rate · ${rateTime(rates.updatedAt)}` : "CoinGecko"}</span></div>
            <CircleValue c={c} rateNow={rate} />
          </Reveal>
          <Reveal delay={120}><NairaCheck amountUsdc={each} everyDays={c.roundSecs < 86400 ? 7 : Math.round(c.roundSecs / 86400)} /></Reveal>
          <Reveal className="card" delay={140}>
            <div className="card-head"><h3>Onchain</h3></div>
            <div className="kv"><span>Circle</span><a className="num row" style={{ gap: 6 }} href={explorer("address", c.address)} target="_blank" rel="noreferrer">{short(c.address)}<ExternalLink size={14} /></a></div>
            <div className="kv"><span>Vault</span><a className="num row" style={{ gap: 6 }} href={explorer("address", c.vault)} target="_blank" rel="noreferrer">{short(c.vault)}<ExternalLink size={14} /></a></div>
            <div className="kv"><span>Paid out so far</span><span className="num">{usd(toUsdc(c.totalPaidOut))}</span></div>
          </Reveal>
        </div>
      </div>
      {barAction && (
        <div className="actionbar">
          {barAction}
          {["join", "pay", "refund", "dissolve"].includes(busy) || (c.status === "active" && myIdx >= 0 && !c.paid[myIdx]) || (c.status === "forming" && myIdx < 0) ? <WalletNote /> : null}
          <WalletLockHint show={sign.late && ["join", "pay", "refund", "dissolve"].includes(busy)} onCancel={cancelSign} onRetry={() => { const last = lastRun.current; cancelSign(); if (last) run(last.label, last.build, last.ok); }} />
        </div>
      )}
    </div>
  );
}
