"use client";
import Link from "next/link";
import { Mark } from "./Logo";
import { Connect } from "./Connect";
import { useRates } from "@/lib/hooks";
import { naira } from "@/lib/format";
import { CLUSTER } from "@/lib/config";

export function Header() {
  const rates = useRates();
  return (
    <header className="top">
      <div className="wrap">
        <Link href="/" className="logo"><Mark />ajo</Link>
        <span className="pill warn chip-net">{CLUSTER}</span>
        <span className="rate">
          {rates ? <><i className="live-dot" /><span className="lbl">1 USDC</span> <b className="num">{naira(rates.usdcNgn)}</b><span className="src">· CoinGecko</span></> : <span className="skel" style={{ width: 150, height: 18 }} />}
        </span>
        <Connect menu />
      </div>
    </header>
  );
}
