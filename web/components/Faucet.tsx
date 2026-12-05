"use client";
import { useState } from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import { Droplets, Loader2 } from "lucide-react";
import { useToast } from "./ui";
import { refreshBalance } from "@/lib/hooks";

export function FaucetButton({ className = "btn" }: { className?: string; onDone?: () => void }) {
  const { publicKey } = useWallet();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  if (!publicKey) return null;
  const go = async () => {
    setBusy(true);
    const d = await fetch("/api/faucet", { method: "POST", body: JSON.stringify({ wallet: publicKey.toBase58() }) }).then((r) => r.json()).catch(() => ({ error: "Network error. Try again." }));
    setBusy(false);
    if (d.error) toast.err(d.error); else { toast.ok("500 test USDC is in your wallet", d.sig); refreshBalance(); }
  };
  return <button className={className} onClick={go} disabled={busy}>{busy ? <Loader2 size={16} className="spin" /> : <Droplets size={16} />}{busy ? "Sending test USDC…" : "Get 500 test USDC"}</button>;
}
