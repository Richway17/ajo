"use client";
import { useEffect, useMemo, useState } from "react";
import type { CircleView } from "@/lib/ajo";
import { naira, toUsdc, usd } from "@/lib/format";

/** Prices every contribution this circle has collected at the USDC/NGN rate when its round opened. */
export function CircleValue({ c, rateNow }: { c: CircleView; rateNow?: number }) {
  const rounds = useMemo(() => {
    if (c.status === "forming") return [];
    const out: { t: number; usdc: number }[] = [];
    const n = c.members.length, each = toUsdc(c.contribution);
    for (let r = 0; r < n; r++) {
      const t = c.roundOpenedAt[r];
      if (!t) break;
      const payers = r < c.currentRound ? n : r === c.currentRound ? c.paid.filter(Boolean).length : 0;
      if (payers) out.push({ t, usdc: payers * each });
    }
    return out;
  }, [c]);

  const [pts, setPts] = useState<[number, number][] | null>(null);
  useEffect(() => {
    if (!rounds.length) return;
    const from = rounds[0].t, to = Math.floor(Date.now() / 1000);
    fetch(`/api/cg?kind=range&from=${from}&to=${to}`).then((r) => r.json()).then((d) => setPts(d.points ?? [])).catch(() => setPts([]));
  }, [rounds]);

  if (!rounds.length)
    return <p className="muted small" style={{ margin: 0 }}>Nothing paid in yet. Once contributions start, this shows what they were worth in naira when paid and what they&apos;re worth now.</p>;

  const at = (t: number) => {
    if (!pts?.length) return undefined;
    let best = pts[0];
    for (const p of pts) if (Math.abs(p[0] / 1000 - t) < Math.abs(best[0] / 1000 - t)) best = p;
    return best[1];
  };
  const total = rounds.reduce((s, r) => s + r.usdc, 0);
  const then = pts ? rounds.reduce((s, r) => s + r.usdc * (at(r.t) ?? NaN), 0) : NaN;
  const now = rateNow ? total * rateNow : NaN;
  const diff = now - then;
  const flat = !isNaN(diff) && Math.abs(diff) < Math.max(1, then * 0.001);

  return (
    <div>
      <div className="kv"><span>Paid in so far</span><span className="num">{usd(total)}</span></div>
      <div className="kv"><span>Naira value when paid</span><span className="num">{isNaN(then) ? "…" : naira(then)}</span></div>
      <div className="kv"><span>Naira value today</span><span className="num">{isNaN(now) ? "…" : naira(now)}</span></div>
      <div className="kv"><span>Change</span>
        <span className="num" style={{ color: isNaN(diff) || flat ? undefined : diff > 0 ? "var(--up)" : "var(--down)" }}>
          {isNaN(diff) ? "…" : flat ? "No real change yet" : `${diff >= 0 ? "+" : "−"}${naira(Math.abs(diff))}`}
        </span>
      </div>
      <p className="small dim" style={{ marginTop: 10 }}>Each round is priced at CoinGecko&apos;s USDC/NGN rate when it opened.</p>
    </div>
  );
}
