"use client";
import { useEffect, useRef, useState } from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import { useWalletModal } from "@solana/wallet-adapter-react-ui";
import { Check, ChevronDown, Copy, ExternalLink, LogOut, Wallet } from "lucide-react";
import { short, toUsdc, usd } from "@/lib/format";
import { explorer } from "@/lib/config";
import { useUsdcBalance } from "@/lib/hooks";
import { FaucetButton } from "./Faucet";

/** Connect button; once connected, a wallet menu with test-USDC balance, faucet, copy and disconnect. */
export function Connect({ big, label = "Connect wallet", menu = false }: { big?: boolean; label?: string; menu?: boolean }) {
  const { publicKey, disconnect, connecting } = useWallet();
  const { setVisible } = useWalletModal();
  const { bal } = useUsdcBalance();
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const h = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", h); return () => document.removeEventListener("mousedown", h);
  }, [open]);

  if (!publicKey) {
    return (
      <button className={`btn primary ${big ? "lg block" : "sm"}`} onClick={() => setVisible(true)} disabled={connecting}>
        <Wallet size={big ? 19 : 16} />{connecting ? "Connecting…" : label}
      </button>
    );
  }
  const addr = publicKey.toBase58();
  if (!menu) return null; // in-page spots: once connected, the page shows its own action
  return (
    <div className="wmenu" ref={ref}>
      <button className="btn sm wbtn" onClick={() => setOpen(!open)} aria-expanded={open}>
        <span className="wbal num">{bal === null ? "…" : usd(toUsdc(bal))}</span>
        <span className="waddr num">{short(addr)}</span>
        <ChevronDown size={15} />
      </button>
      {open && (
        <div className="wpop">
          <div className="label">Test USDC balance</div>
          <div className="num" style={{ fontSize: 28, fontWeight: 800, letterSpacing: "-0.03em", marginTop: 4 }}>{bal === null ? "…" : usd(toUsdc(bal))}</div>
          <FaucetButton className="btn primary block" />
          <p className="hint" style={{ marginTop: 2 }}>Devnet test money. No SOL needed: Ajo pays network fees.</p>
          <div className="wrow">
            <button className="btn sm ghost" onClick={() => { navigator.clipboard?.writeText(addr); setCopied(true); setTimeout(() => setCopied(false), 1500); }}>
              {copied ? <Check size={15} /> : <Copy size={15} />}{copied ? "Copied" : short(addr)}
            </button>
            <a className="btn sm ghost" href={explorer("address", addr)} target="_blank" rel="noreferrer"><ExternalLink size={15} />Explorer</a>
            <button className="btn sm ghost" onClick={() => { setOpen(false); disconnect(); }}><LogOut size={15} />Disconnect</button>
          </div>
        </div>
      )}
    </div>
  );
}
