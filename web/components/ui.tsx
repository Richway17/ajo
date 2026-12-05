"use client";
import { createContext, ReactNode, useCallback, useContext, useEffect, useRef, useState } from "react";
import { CheckCircle2, XCircle } from "lucide-react";
import { explorer } from "@/lib/config";
import type { CircleView } from "@/lib/ajo";

/* ---------- toasts ---------- */
type T = { id: number; kind: "ok" | "err"; text: string; sig?: string };
const Ctx = createContext<{ ok: (t: string, sig?: string) => void; err: (t: string) => void }>({ ok: () => {}, err: () => {} });
export const useToast = () => useContext(Ctx);
export function ToastProvider({ children }: { children: ReactNode }) {
  const [list, setList] = useState<T[]>([]);
  const push = useCallback((t: Omit<T, "id">) => {
    const id = Date.now() + Math.random();
    setList((l) => [...l.slice(-2), { ...t, id }]);
    setTimeout(() => setList((l) => l.filter((x) => x.id !== id)), t.kind === "err" ? 7000 : 5000);
  }, []);
  const api = useRef({ ok: (text: string, sig?: string) => push({ kind: "ok", text, sig }), err: (text: string) => push({ kind: "err", text }) });
  return (
    <Ctx.Provider value={api.current}>
      {children}
      <div className="toasts" aria-live="polite">
        {list.map((t) => (
          <div key={t.id} className={`toast ${t.kind}`}>
            {t.kind === "ok" ? <CheckCircle2 size={20} /> : <XCircle size={20} />}
            <span>{t.text}</span>
            {t.sig && <a href={explorer("tx", t.sig)} target="_blank" rel="noreferrer">View tx</a>}
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}

/* ---------- reveal on scroll ---------- */
export function Reveal({ children, delay = 0, className = "", as: Tag = "div" }: { children: ReactNode; delay?: number; className?: string; as?: "div" | "section" }) {
  const ref = useRef<HTMLDivElement>(null);
  const [inView, setIn] = useState(false);
  useEffect(() => {
    const el = ref.current; if (!el) return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setIn(true); io.disconnect(); } }, { threshold: 0.12 });
    io.observe(el); return () => io.disconnect();
  }, []);
  return <Tag ref={ref} className={`reveal ${inView ? "in" : ""} ${className}`} style={{ transitionDelay: `${delay}ms` }}>{children}</Tag>;
}

/* ---------- count-up numbers ---------- */
export function CountUp({ value, format, ms = 900 }: { value: number; format: (v: number) => string; ms?: number }) {
  const [v, setV] = useState(value);
  const from = useRef(0);
  useEffect(() => {
    if (!isFinite(value)) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { setV(value); from.current = value; return; }
    const start = performance.now(), a = from.current;
    let raf = 0;
    const tick = (t: number) => {
      const p = Math.min(1, (t - start) / ms), e = 1 - Math.pow(1 - p, 3);
      setV(a + (value - a) * e);
      if (p < 1) raf = requestAnimationFrame(tick); else from.current = value;
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, ms]);
  return <span className="num">{format(v)}</span>;
}

/* ---------- avatars ---------- */
const HUES = [220, 262, 199, 330, 28, 160, 290, 12, 240, 180];
export function Avatar({ name, seed, empty, size }: { name: string; seed: number; empty?: boolean; size?: number }) {
  const sz = size ? { width: size, height: size, fontSize: size * 0.4 } : undefined;
  if (empty) return <span className="avatar empty" style={sz}>{seed + 1}</span>;
  const ini = name.trim().split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase() || "?";
  const h = HUES[seed % HUES.length];
  return <span className="avatar" style={{ ...sz, background: `linear-gradient(140deg, hsl(${h} 70% 52%), hsl(${h + 25} 65% 38%))` }}>{ini}</span>;
}

/* ---------- status ---------- */
export function StatusPill({ c }: { c: CircleView }) {
  if (c.status === "forming") return <span className="pill blue"><i className="d" />Open seats</span>;
  if (c.status === "active") return <span className="pill up"><i className="d" />Round {c.currentRound + 1} of {c.members.length}</span>;
  if (c.status === "completed") return <span className="pill">Completed</span>;
  return <span className="pill down">Closed</span>;
}

/* ---------- progress ring ---------- */
export function ProgressRing({ value, stroke = 12, children }: { value: number; stroke?: number; children?: ReactNode }) {
  const size = 168, r = (size - stroke) / 2, c = 2 * Math.PI * r;
  const [shown, setShown] = useState(0);
  useEffect(() => { const t = requestAnimationFrame(() => setShown(Math.max(0, Math.min(1, value)))); return () => cancelAnimationFrame(t); }, [value]);
  return (
    <div className="pring" style={{ position: "relative", flex: "none" }}>
      <svg viewBox={`0 0 ${size} ${size}`} width="100%" height="100%" style={{ transform: "rotate(-90deg)", overflow: "visible" }}>
        <defs><linearGradient id="pr" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#6b97ff" /><stop offset="1" stopColor="#2f6bff" /></linearGradient></defs>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(255,255,255,.07)" strokeWidth={stroke} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="url(#pr)" strokeWidth={stroke} strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c * (1 - shown)} opacity={shown > 0 ? 1 : 0}
          style={{ transition: "stroke-dashoffset 1s cubic-bezier(.22,1,.36,1)", filter: "drop-shadow(0 0 10px rgba(47,107,255,.45))" }} />
      </svg>
      <div style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", textAlign: "center" }}>{children}</div>
    </div>
  );
}
