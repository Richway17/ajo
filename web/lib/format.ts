import { USDC_DECIMALS } from "./config";

export const toUsdc = (base: number) => base / 10 ** USDC_DECIMALS;
export const fromUsdc = (u: number) => Math.round(u * 10 ** USDC_DECIMALS);

export function naira(v: number, opts: { compact?: boolean } = {}) {
  if (!isFinite(v)) return "₦—";
  if (opts.compact && Math.abs(v) >= 1_000_000)
    return "₦" + (v / 1_000_000).toFixed(v >= 10_000_000 ? 1 : 2).replace(/\.0+$/, "") + "m";
  return "₦" + Math.round(v).toLocaleString("en-NG");
}
export function usd(v: number) {
  return "$" + v.toLocaleString("en-US", { minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2 });
}
export const short = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`;

export function duration(secs: number) {
  if (secs % 604800 === 0) { const w = secs / 604800; return w === 1 ? "weekly" : `every ${w} weeks`; }
  if (secs % 86400 === 0) { const d = secs / 86400; return d === 1 ? "daily" : `every ${d} days`; }
  if (secs % 3600 === 0) { const h = secs / 3600; return h === 1 ? "hourly" : `every ${h} hours`; }
  const m = Math.round(secs / 60); return m === 1 ? "every minute" : `every ${m} minutes`;
}

export function countdown(target: number, now: number) {
  let s = Math.max(0, Math.floor(target - now));
  const d = Math.floor(s / 86400); s -= d * 86400;
  const h = Math.floor(s / 3600); s -= h * 3600;
  const m = Math.floor(s / 60); s -= m * 60;
  if (d) return `${d}d ${h}h`;
  if (h) return `${h}h ${m}m`;
  return `${m}m ${s.toString().padStart(2, "0")}s`;
}

export function dateTime(ts: number) {
  return new Date(ts * 1000).toLocaleString("en-NG", {
    timeZone: "Africa/Lagos", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit",
  });
}

/** "15:42 WAT" for a rate snapshot time (ms or s). */
export function rateTime(ts: number) {
  const ms = ts > 1e12 ? ts : ts * 1000;
  return new Date(ms).toLocaleTimeString("en-GB", { timeZone: "Africa/Lagos", hour: "2-digit", minute: "2-digit" }) + " WAT";
}
