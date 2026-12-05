"use client";
import { useMemo, useState } from "react";
import { useHistory, useRates } from "@/lib/hooks";
import { naira, usd } from "@/lib/format";
import { RateChart } from "./RateChart";

const WINDOWS = [
  { days: 365, label: "1 year" },
  { days: 1095, label: "3 years" },
  { days: 1825, label: "5 years" },
];

/**
 * Replays real CoinGecko history: someone pays a fixed USDC amount every week
 * for the chosen window. Compare holding those dollars today against having kept
 * the same payments as naira.
 */
export function NairaCheck({ amountUsdc, everyDays = 7, compact = false }: { amountUsdc: number; everyDays?: number; compact?: boolean }) {
  const [days, setDays] = useState(365);
  const hist = useHistory(days);
  const live = useRates()?.usdcNgn;
  const maxDays = hist?.maxDays ?? 365;

  const r = useMemo(() => {
    const pts = hist?.points;
    if (!pts || pts.length < 10) return null;
    const step = Math.max(1, Math.round(everyDays));
    let ngnKept = 0, n = 0;
    for (let i = 0; i < pts.length - 1; i += step) { ngnKept += amountUsdc * pts[i][1]; n++; }
    const now = live ?? pts[pts.length - 1][1], first = pts[0][1]; // same live rate as the rest of the page
    const usdcToday = n * amountUsdc * now;
    return { n, ngnKept, usdcToday, diff: usdcToday - ngnKept, nairaMove: (now / first - 1) * 100, first, now, pts };
  }, [hist, amountUsdc, everyDays, live]);

  return (
    <div className="card">
      <div className="section-head" style={{ marginBottom: 14 }}>
        <div>
          <div className="label">Naira check</div>
          <h3 style={{ marginTop: 6 }}>Dollars or naira: what would your contributions be worth today?</h3>
        </div>
      </div>
      <div className="seg" style={{ marginBottom: 16 }}>
        {WINDOWS.map((w) => (
          <button key={w.days} className={days === w.days ? "on" : ""} disabled={w.days > maxDays}
            title={w.days > maxDays ? "Needs a CoinGecko paid plan for older history" : ""}
            onClick={() => setDays(w.days)} style={w.days > maxDays ? { opacity: .6, cursor: "not-allowed" } : undefined}>
            {w.label}
          </button>
        ))}
      </div>
      {!r ? <div className="stack"><div className="skel" style={{ height: 22, width: "60%" }} /><div className="skel" style={{ height: 180 }} /></div> : (
        <>
          <p className="muted" style={{ marginTop: 0 }}>
            {usd(amountUsdc)} every {everyDays === 7 ? "week" : everyDays === 1 ? "day" : `${everyDays} days`} for the last {WINDOWS.find((w) => w.days === days)?.label}: {r.n} payments.
          </p>
          <div className="grid" style={{ gridTemplateColumns: "1fr 1fr", gap: 12, margin: "14px 0" }}>
            <div className="inset">
              <div className="label">Saved in USDC</div>
              <div className="num" style={{ fontSize: 28, fontWeight: 800, letterSpacing: "-0.03em", marginTop: 6 }}>{naira(r.usdcToday, { compact: true })}</div>
              <div className="small muted">value today</div>
            </div>
            <div className="inset">
              <div className="label">Kept as naira</div>
              <div className="num" style={{ fontSize: 28, fontWeight: 800, letterSpacing: "-0.03em", marginTop: 6 }}>{naira(r.ngnKept, { compact: true })}</div>
              <div className="small muted">same payments, in cash</div>
            </div>
          </div>
          <p style={{ fontWeight: 600, margin: "4px 0 14px" }}>
            {r.nairaMove >= 0
              ? <>The dollar rose {r.nairaMove.toFixed(1)}% against the naira in this window, so the USDC savings come out <span className="up-t">{naira(Math.abs(r.diff), { compact: true })} ahead</span>.</>
              : <>The naira gained {Math.abs(r.nairaMove).toFixed(1)}% on the dollar in this window, so the USDC savings come out <span style={{ color: "var(--down)" }}>{naira(Math.abs(r.diff), { compact: true })} behind</span>. The dollar doesn&apos;t always win.</>}
          </p>
          {!compact && <RateChart points={r.pts} />}
          <p className="small muted" style={{ marginTop: 12 }}>
            1 USDC was {naira(r.first)} at the start and is {naira(r.now)} at today&apos;s live rate. Daily USDC/NGN closes from CoinGecko. This compares exchange rates only; it leaves out bank interest and price inflation.
            {maxDays < 1825 && " Longer windows unlock with a CoinGecko paid key."}
          </p>
        </>
      )}
    </div>
  );
}
