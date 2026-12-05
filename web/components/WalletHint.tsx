"use client";
import { useEffect, useRef, useState } from "react";
import { Zap } from "lucide-react";

/** Shown next to any step that opens the wallet. */
export function WalletNote() {
  return (
    <p className="hint" style={{ marginTop: 10, lineHeight: 1.45 }}>
      Your wallet may show a tiny network fee and a new-site notice. Ajo pays the fee; you need 0 SOL.
    </p>
  );
}

/** If the wallet has been sitting on "Approve…" for 8s, offer cancel / retry. */
export function WalletLockHint({ show, onCancel, onRetry }: { show: boolean; onCancel: () => void; onRetry?: () => void }) {
  if (!show) return null;
  return (
    <div className="inset" style={{ marginTop: 12 }}>
      <p style={{ fontWeight: 600, lineHeight: 1.45 }}>Waiting for your wallet. If it&apos;s locked, open it and unlock to see the request.</p>
      <div className="row" style={{ marginTop: 10, gap: 8 }}>
        <button type="button" className="btn sm" onClick={onCancel}>Cancel</button>
        {onRetry && <button type="button" className="btn sm" onClick={onRetry}>Try again</button>}
      </div>
    </div>
  );
}

/** Tracks an in-flight wallet signature: 8s late flag and a generation so Cancel ignores a late approve. */
export function useSignWait() {
  const gen = useRef(0);
  const [waiting, setWaiting] = useState(false);
  const [late, setLate] = useState(false);

  useEffect(() => {
    if (!waiting) { setLate(false); return; }
    const t = setTimeout(() => setLate(true), 8000);
    return () => clearTimeout(t);
  }, [waiting]);

  const start = () => { const g = ++gen.current; setWaiting(true); setLate(false); return g; };
  const still = (g: number) => g === gen.current;
  const finish = (g: number) => { if (g === gen.current) { setWaiting(false); setLate(false); } };
  const cancel = () => { gen.current += 1; setWaiting(false); setLate(false); };
  return { waiting, late, start, still, finish, cancel };
}

export function FeeZap({ children }: { children: React.ReactNode }) {
  return <span className="hint row" style={{ gap: 6 }}><Zap size={14} className="accent-t" />{children}</span>;
}
