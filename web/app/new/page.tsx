"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useAnchorWallet, useConnection } from "@solana/wallet-adapter-react";
import { AlertTriangle, ArrowLeft, Loader2, Minus, Plus, RotateCcw, Sparkles, Zap } from "lucide-react";
import { createCircleTx, getProgram, sendSponsored } from "@/lib/ajo";
import { useRates, useUsdcBalance } from "@/lib/hooks";
import { fromUsdc, naira, toUsdc, usd } from "@/lib/format";
import { MAX_SEATS } from "@/lib/config";
import { DEMO_MEMBERS } from "@/lib/demo";
import { Connect } from "@/components/Connect";
import { Avatar, useToast } from "@/components/ui";
import { FaucetButton } from "@/components/Faucet";
import { WalletLockHint, WalletNote, useSignWait } from "@/components/WalletHint";

const SCHEDULES = [
  { secs: 120, label: "2 min", note: "for a quick test" },
  { secs: 86400, label: "Daily" },
  { secs: 604800, label: "Weekly" },
  { secs: 2592000, label: "Monthly", note: "every 30 days" },
];

export default function NewCircle() {
  const wallet = useAnchorWallet();
  const { connection } = useConnection();
  const router = useRouter();
  const toast = useToast();
  const rates = useRates();
  const [name, setName] = useState("");
  const [amount, setAmount] = useState("50");
  const [secs, setSecs] = useState(120);
  const [seats, setSeats] = useState(3);
  const [labels, setLabels] = useState<string[]>(Array(MAX_SEATS).fill(""));
  const [practice, setPractice] = useState(DEMO_MEMBERS.length > 0);
  const [stage, setStage] = useState<"" | "sign" | "send" | "done">("");
  const busy = stage !== "";
  const sign = useSignWait();
  const { bal } = useUsdcBalance();
  const [err, setErr] = useState("");

  const each = Number(amount) || 0;
  const rate = rates?.usdcNgn;
  const setLabel = (i: number, v: string) => setLabels((l) => l.map((x, j) => (j === i ? v.slice(0, 16) : x)));
  const sched = SCHEDULES.find((s) => s.secs === secs)!;

  const rounds = seats, total = secs * rounds;
  const span = total >= 86400 * 2 ? `${Math.round(total / 86400)} days` : total >= 3600 ? `${Math.round(total / 3600)} hours` : `${Math.round(total / 60)} minutes`;
  const seatHint = `${seats} seats means ${rounds} rounds, about ${span} in total. Seat number is the payout order: seat 1 (you) collects first, seat ${seats} collects last.`;
  const open = practice ? seats - 3 : seats - 1;
  const practiceHint = practice
    ? `Tunde and Ngozi are server wallets. They join when the circle is created, and they pay their share a few seconds after you pay, so you can run the circle alone. If they haven't, tap “Ask practice members to pay”.${open > 0 ? ` The other ${open} ${open === 1 ? "seat stays" : "seats stay"} open for your invite link; the circle starts when every seat is taken.` : " With you in seat 1, the circle starts as soon as they join."}`
    : "Off: every seat after yours is claimed by people you invite.";
  const createLabel = stage === "sign" ? "Approve in your wallet…" : stage === "send" ? "Creating your circle onchain…" : stage === "done" ? "Opening your circle…" : "Create circle";

  async function submit() {
    setErr("");
    if (!wallet) return;
    if (!name.trim()) return setErr("Give the circle a name.");
    if (!labels[0].trim()) return setErr("Add your name for seat 1.");
    if (!(each > 0 && each <= 100000)) return setErr("Enter a contribution between 1 and 100,000 USDC.");
    if (practice && seats < 3) return setErr("Practice members need two open seats: use at least 3 seats.");
    const g = sign.start();
    setStage("sign");
    try {
      const program = getProgram(connection, wallet);
      const names = labels.slice(0, seats).map((l) => l.trim());
      // Practice members fill the last two seats, so leave those unnamed for them.
      if (practice) { names[seats - 1] = ""; names[seats - 2] = ""; }
      const { tx, circle } = await createCircleTx(program, wallet.publicKey, name.trim(), fromUsdc(each), secs, seats, names);
      const sig = await sendSponsored(connection, { signTransaction: async (t) => {
        const r = await wallet.signTransaction(t);
        if (!sign.still(g)) throw new Error("cancelled");
        setStage("send");
        return r;
      } }, tx);
      if (!sign.still(g)) return;
      setStage("done");
      sign.finish(g);
      toast.ok("Circle created. Fees covered by Ajo.", sig);
      if (practice) fetch("/api/demo-members", { method: "POST", body: JSON.stringify({ circle: circle.toBase58() }) }).catch(() => {});
      router.push(`/c/${circle.toBase58()}?created=1${practice ? "&practice=1" : ""}`);
    } catch (e) {
      if (!sign.still(g)) return;
      const m = (e as Error).message.split("\n")[0];
      setErr(/cancelled/i.test(m) && !/reject|declin/i.test(m) ? "" : /reject|declin|cancel/i.test(m) ? "You cancelled the request in your wallet. Nothing was sent." : m);
      setStage("");
      sign.finish(g);
    }
  }
  function cancelSign() { sign.cancel(); setStage(""); }

  return (
    <div className="wrap" style={{ padding: "36px 24px 60px", maxWidth: 1040 }}>
      <Link href="/" className="row small muted" style={{ gap: 6 }}><ArrowLeft size={16} />Back</Link>
      <h1 style={{ fontSize: "clamp(32px,5vw,48px)", marginTop: 14 }}>Start a circle</h1>
      <p className="lead" style={{ marginTop: 10 }}>Set the amount and the number of seats. You don&apos;t need anyone&apos;s wallet address: friends claim a seat from your invite link.</p>

      <div className="split" style={{ marginTop: 30 }}>
        <div className="card stack" style={{ gap: 22 }}>
          <label className="field"><span>Circle name</span>
            <input className="input" value={name} maxLength={32} placeholder="e.g. Yaba Office Ajo" onChange={(e) => setName(e.target.value)} />
          </label>
          <label className="field"><span>Each member pays (USDC)</span>
            <input className="input num" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^0-9.]/g, ""))} />
            <span className="hint num">{rate && each ? `About ${naira(each * rate)} per round at today's rate` : " "}</span>
          </label>
          <div className="field"><span>How often</span>
            <div className="seg">{SCHEDULES.map((s) => <button key={s.secs} className={secs === s.secs ? "on" : ""} onClick={() => setSecs(s.secs)}>{s.label}</button>)}</div>
            {sched.note && <span className="hint">{sched.label}: {sched.note}.</span>}
          </div>
          <div className="field"><span>Seats</span>
            <div className="row">
              <div className="stepper">
                <button aria-label="Fewer seats" disabled={seats <= 2} onClick={() => setSeats(seats - 1)}><Minus size={18} /></button>
                <b className="num">{seats}</b>
                <button aria-label="More seats" disabled={seats >= MAX_SEATS} onClick={() => setSeats(seats + 1)}><Plus size={18} /></button>
              </div>
              <span className="hint">{seatHint}</span>
            </div>
          </div>
          <div className="field"><span>Seat names <span className="dim">(optional except yours)</span></span>
            <div className="stack" style={{ gap: 8 }}>
              {Array.from({ length: seats }, (_, i) => {
                const bot = practice && i >= seats - 2;
                return (
                  <div key={i} className="row" style={{ flexWrap: "nowrap", gap: 10 }}>
                    <Avatar name={labels[i] || ""} seed={i} empty={!labels[i] && i > 0} />
                    <input className="input" value={bot ? "" : labels[i]} disabled={bot} maxLength={16}
                      placeholder={i === 0 ? "Your name" : bot ? `Practice member (${DEMO_MEMBERS[i - (seats - 2)]?.name})` : "Open seat: whoever joins names it"}
                      onChange={(e) => setLabel(i, e.target.value)} />
                  </div>
                );
              })}
            </div>
          </div>
          {DEMO_MEMBERS.length > 0 && (
            <label className="inset row" style={{ cursor: "pointer", flexWrap: "nowrap", alignItems: "flex-start" }}>
              <input type="checkbox" checked={practice} onChange={(e) => { setPractice(e.target.checked); if (e.target.checked && seats < 3) setSeats(3); }} style={{ width: 20, height: 20, accentColor: "#2f6bff", marginTop: 2 }} />
              <span><b>Fill seats {seats - 1} and {seats} with practice members</b><br /><span className="small muted">{practiceHint}</span></span>
            </label>
          )}
        </div>

        <div className="stack" style={{ position: "sticky", top: 90 }}>
          <div className="card">
            <div className="label">Summary</div>
            <div className="num" style={{ fontSize: 40, fontWeight: 800, letterSpacing: "-0.035em", marginTop: 10 }}>{rate ? naira(each * seats * rate) : usd(each * seats)}</div>
            <div className="small muted">pot when full, each round · {usd(each * seats)}</div>
            <div style={{ marginTop: 18 }}>
              <div className="kv"><span>Members</span><span className="num">{seats}</span></div>
              <div className="kv"><span>Each pays</span><span className="num">{usd(each)}{rate ? ` · ${naira(each * rate)}` : ""}</span></div>
              <div className="kv"><span>Schedule</span><span>{sched.label} · {rounds} rounds</span></div>
              <div className="kv"><span>Network fees</span><span className="row" style={{ gap: 6 }}><Zap size={15} className="accent-t" />Covered</span></div>
            </div>
            <div style={{ marginTop: 20 }}>
              {!wallet ? <Connect big label="Connect wallet to create" /> : (
                <button className="btn primary lg block" disabled={busy} onClick={submit}>{busy ? <Loader2 size={18} className="spin" /> : <Sparkles size={18} />}{createLabel}</button>
              )}
              {wallet && <WalletNote />}
              <WalletLockHint show={stage === "sign" && sign.late} onCancel={cancelSign} onRetry={() => { cancelSign(); submit(); }} />
              {err && (
                <div className="errcard" style={{ marginTop: 14 }}>
                  <AlertTriangle size={18} />
                  <div style={{ flex: 1 }}>
                    <b>Couldn&apos;t create the circle</b>
                    <p className="small muted" style={{ marginTop: 4 }}>{err}</p>
                    <button className="btn sm" style={{ marginTop: 10 }} onClick={submit}><RotateCcw size={15} />Try again</button>
                  </div>
                </div>
              )}
              {wallet && (
                <div className="inset" style={{ marginTop: 14 }}>
                  <div className="row between"><span className="small muted">Your test USDC</span><b className="num">{bal === null ? "…" : usd(toUsdc(bal))}</b></div>
                  {bal !== null && bal < fromUsdc(each) && <div style={{ marginTop: 10 }}><FaucetButton className="btn sm block" /></div>}
                  <p className="hint" style={{ marginTop: 8 }}>Creating is free. You pay {usd(each)} once round 1 opens.</p>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
