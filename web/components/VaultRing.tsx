"use client";
import { Lock, Zap } from "lucide-react";
import { naira } from "@/lib/format";
import { CountUp } from "./ui";

const SEATS = ["Ada", "Tunde", "Ngozi", "Bayo", "Kemi", "Chidi", "Funke", "Musa"];
const HUES = [220, 262, 199, 330, 28, 160, 290, 12];

/** Code-built product visual: eight seats orbit the vault and light up as each one pays in. */
export function VaultRing({ each = 50, rate }: { each?: number; rate?: number }) {
  const C = 230, R = 172;
  const pot = each * SEATS.length * (rate || 0);
  return (
    <div className="ring-wrap">
      <div className="orb" style={{ width: 360, height: 360, left: "50%", top: "50%", transform: "translate(-50%,-50%)", background: "rgba(47,107,255,.32)" }} />
      <svg viewBox="0 0 460 460" width="100%" height="100%" role="img" aria-label="Eight members around a shared vault">
        <defs>
          <radialGradient id="vg" cx="50%" cy="35%" r="70%"><stop offset="0" stopColor="#1d2a4f" /><stop offset="1" stopColor="#0b0f1a" /></radialGradient>
          <linearGradient id="rg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#6b97ff" /><stop offset="1" stopColor="#2f6bff" stopOpacity=".2" /></linearGradient>
        </defs>
        <circle cx={C} cy={C} r={R + 34} fill="none" stroke="rgba(255,255,255,.05)" />
        <circle cx={C} cy={C} r={R} fill="none" stroke="url(#rg)" strokeWidth="1.5" className="dash-flow" />
        <g className="ring-spin">
          {SEATS.map((s, i) => {
            const a = (i / SEATS.length) * Math.PI * 2 - Math.PI / 2;
            const x = C + R * Math.cos(a), y = C + R * Math.sin(a);
            return (
              <g key={s}>
                <line x1={C} y1={C} x2={x} y2={y} stroke="rgba(77,130,255,.35)" strokeWidth="1.2" className="seat-glow" style={{ animationDelay: `${i * 0.7}s` }} />
                <g className="ring-counter">
                  <circle cx={x} cy={y} r="27" fill="#0f131d" stroke="rgba(255,255,255,.14)" />
                  <circle cx={x} cy={y} r="27" fill={`hsl(${HUES[i]} 70% 50%)`} className="seat-glow" style={{ animationDelay: `${i * 0.7}s` }} />
                  <circle cx={x} cy={y} r="33" fill="none" stroke="rgba(77,130,255,.6)" strokeWidth="2" className="seat-glow" style={{ animationDelay: `${i * 0.7}s` }} />
                  <text x={x} y={y + 5.5} textAnchor="middle" fill="#fff" fontSize="15" fontWeight="800" fontFamily="inherit">{s.slice(0, 2).toUpperCase()}</text>
                </g>
              </g>
            );
          })}
        </g>
        <circle cx={C} cy={C} r="92" fill="url(#vg)" stroke="rgba(120,160,255,.35)" strokeWidth="1.5" />
        <circle cx={C} cy={C} r="104" fill="none" stroke="rgba(255,255,255,.06)" />
      </svg>
      <div style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", pointerEvents: "none" }}>
        <div style={{ textAlign: "center" }}>
          <div className="label" style={{ fontSize: 11.5 }}>Pot this round</div>
          <div style={{ fontSize: 30, fontWeight: 800, letterSpacing: "-0.03em", marginTop: 2 }}>
            {rate ? <CountUp value={pot} format={(v) => naira(v)} ms={1400} /> : <span className="num">${each * SEATS.length}</span>}
          </div>
          <div className="small dim num">{SEATS.length} × ${each} USDC</div>
        </div>
      </div>
      <div className="pill" style={{ position: "absolute", left: 0, bottom: 0, background: "rgba(15,17,22,.9)", height: 34 }}><Lock size={14} />Program-owned vault</div>
      <div className="pill blue" style={{ position: "absolute", right: 0, top: 0, height: 34, background: "rgba(15,22,45,.9)" }}><Zap size={14} />Fees covered</div>
    </div>
  );
}
