"use client";
import Link from "next/link";
import { ArrowUpRight, Users } from "lucide-react";
import type { CircleView } from "@/lib/ajo";
import { duration, naira, toUsdc, usd } from "@/lib/format";
import { StatusPill } from "./ui";
export { StatusPill } from "./ui";

export function CircleCard({ c, me, rate }: { c: CircleView; me?: string; rate?: number }) {
  const n = c.members.length;
  const pot = toUsdc(c.contribution) * n;
  const seat = me ? c.members.indexOf(me) : -1;
  const joined = c.joined.filter(Boolean).length;
  const paid = c.paid.filter(Boolean).length;
  const progress = c.status === "forming" ? joined / n : c.status === "active" ? (c.currentRound + paid / n) / n : 1;
  return (
    <Link href={`/c/${c.address}`} className="card hover ccard">
      <div className="row between" style={{ flexWrap: "nowrap" }}>
        <h3 style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{c.name}</h3>
        <StatusPill c={c} />
      </div>
      <div className="amt num">{rate ? naira(pot * rate) : usd(pot)}</div>
      <div className="small muted" style={{ marginTop: 2 }}>pot when full · {usd(toUsdc(c.contribution))} each, {duration(c.roundSecs)}</div>
      <div className="bar" style={{ marginTop: 18 }}><i style={{ width: `${Math.max(4, progress * 100)}%` }} /></div>
      <div className="row between small" style={{ marginTop: 12 }}>
        <span className="row muted" style={{ gap: 6 }}><Users size={15} />{c.status === "forming" ? `${joined} of ${n} seats taken` : `${n} members`}</span>
        <span className="row" style={{ gap: 4, color: "var(--text)" }}>{seat >= 0 ? `Your turn: #${seat + 1}` : "Open"}<ArrowUpRight size={16} /></span>
      </div>
    </Link>
  );
}
