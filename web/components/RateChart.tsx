"use client";
import { useEffect, useRef, useState } from "react";
import { naira } from "@/lib/format";

/** Exchange-style area chart with a crosshair and tooltip. */
export function RateChart({ points, height = 220 }: { points: [number, number][]; height?: number }) {
  const ref = useRef<SVGSVGElement>(null);
  const [hover, setHover] = useState<number | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(680);
  useEffect(() => {
    const el = box.current; if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(280, Math.round(e.contentRect.width))));
    ro.observe(el); return () => ro.disconnect();
  }, []);
  if (points.length < 2) return <div ref={box} />;
  const H = height, padL = 0, padR = 70, padT = 14, padB = 28;
  const xs = points.map((p) => p[0]), ys = points.map((p) => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs);
  const lo = Math.min(...ys), hi = Math.max(...ys), span = hi - lo || 1;
  const X = (x: number) => padL + ((x - x0) / (x1 - x0 || 1)) * (W - padL - padR);
  const Y = (y: number) => padT + (1 - (y - lo) / span) * (H - padT - padB);
  const line = points.map((p, i) => `${i ? "L" : "M"}${X(p[0]).toFixed(1)},${Y(p[1]).toFixed(1)}`).join("");
  const area = `${line}L${X(x1)},${H - padB}L${X(x0)},${H - padB}Z`;
  const up = ys[ys.length - 1] >= ys[0];
  const col = "#4d82ff";
  const fmt = (ms: number) => new Date(ms).toLocaleDateString("en-GB", { month: "short", year: "numeric", timeZone: "Africa/Lagos" });
  // Month ticks spread across the window: first, three in between, last.
  const ticks = (W < 480 ? [0, 0.5, 1] : [0, 0.25, 0.5, 0.75, 1]).map((f) => x0 + (x1 - x0) * f);
  const move = (clientX: number) => {
    const r = ref.current!.getBoundingClientRect();
    const sx = ((clientX - r.left) / r.width) * W;
    let best = 0;
    for (let i = 0; i < points.length; i++) if (Math.abs(X(points[i][0]) - sx) < Math.abs(X(points[best][0]) - sx)) best = i;
    setHover(best);
  };
  const h = hover !== null ? points[hover] : null;
  return (
    <div ref={box} style={{ position: "relative" }}>
      <svg ref={ref} className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="USDC to naira over time"
        onMouseMove={(e) => move(e.clientX)} onMouseLeave={() => setHover(null)}
        onTouchMove={(e) => move(e.touches[0].clientX)} onTouchEnd={() => setHover(null)}>
        <defs>
          <linearGradient id="af" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={col} stopOpacity=".38" /><stop offset="1" stopColor={col} stopOpacity="0" /></linearGradient>
        </defs>
        {[0, 0.5, 1].map((f) => {
          const v = lo + span * f;
          return (
            <g key={f}>
              <line x1={padL} x2={W - padR} y1={Y(v)} y2={Y(v)} stroke="rgba(255,255,255,.07)" strokeDasharray="3 6" />
              <text x={W - padR + 10} y={Y(v) + 4}>{naira(v)}</text>
            </g>
          );
        })}
        <path d={area} fill="url(#af)" />
        <path d={line} fill="none" stroke={col} strokeWidth="2.4" strokeLinejoin="round" style={{ filter: "drop-shadow(0 4px 10px rgba(47,107,255,.5))" }} />
        {h ? (
          <g>
            <line x1={X(h[0])} x2={X(h[0])} y1={padT} y2={H - padB} stroke="rgba(255,255,255,.35)" strokeDasharray="3 4" />
            <line x1={padL} x2={W - padR} y1={Y(h[1])} y2={Y(h[1])} stroke="rgba(255,255,255,.18)" strokeDasharray="3 4" />
            <circle cx={X(h[0])} cy={Y(h[1])} r="5.5" fill={col} stroke="#fff" strokeWidth="2" />
          </g>
        ) : (
          <circle cx={X(x1)} cy={Y(ys[ys.length - 1])} r="5" fill={col} stroke="#fff" strokeWidth="2" />
        )}
        {ticks.map((t, i) => (
          <text key={i} x={X(t)} y={H - 6} textAnchor={i === 0 ? "start" : i === ticks.length - 1 ? "end" : "middle"}>{fmt(t)}</text>
        ))}
      </svg>
      {h && (
        <div className="tip num" style={{ left: `${(X(h[0]) / W) * 100}%`, top: `${(Y(h[1]) / H) * 100}%` }}>
          {naira(h[1])}<span>{new Date(h[0]).toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" })}</span>
        </div>
      )}
      <span hidden>{up ? "up" : "down"}</span>
    </div>
  );
}
