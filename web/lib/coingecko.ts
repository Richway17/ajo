// Server-only CoinGecko client. The API key never leaves the server.
import "server-only";

const KEY = process.env.COINGECKO_API_KEY || "";
const PLAN = (process.env.COINGECKO_PLAN || (KEY ? "pro" : "public")) as "pro" | "demo" | "public";
const BASE = PLAN === "pro" ? "https://pro-api.coingecko.com/api/v3" : "https://api.coingecko.com/api/v3";
const HEADERS: Record<string, string> = { accept: "application/json" };
if (KEY && PLAN === "pro") HEADERS["x-cg-pro-api-key"] = KEY;
if (KEY && PLAN === "demo") HEADERS["x-cg-demo-api-key"] = KEY;

/** Paid plans reach back further than the public API's 365 days. */
export const MAX_HISTORY_DAYS = PLAN === "pro" ? 1825 : 365;
export const PLAN_NAME = PLAN;

const cache = new Map<string, { at: number; data: unknown }>();

async function cg<T>(path: string, ttlMs: number): Promise<T> {
  const hit = cache.get(path);
  if (hit && Date.now() - hit.at < ttlMs) return hit.data as T;
  const res = await fetch(BASE + path, { headers: HEADERS, cache: "no-store" });
  if (!res.ok) {
    if (hit) return hit.data as T; // serve stale rather than nothing when rate limited
    throw new Error(`CoinGecko ${res.status}`);
  }
  const data = (await res.json()) as T;
  cache.set(path, { at: Date.now(), data });
  return data;
}

export interface Rates {
  usdcNgn: number; usdcUsd: number; solNgn: number; solUsd: number;
  usdcNgn24h: number; updatedAt: number; plan: string;
}

export async function getRates(): Promise<Rates> {
  type R = Record<string, Record<string, number>>;
  const d = await cg<R>(
    "/simple/price?ids=usd-coin,solana&vs_currencies=ngn,usd&include_24hr_change=true&include_last_updated_at=true",
    60_000
  );
  return {
    usdcNgn: d["usd-coin"].ngn, usdcUsd: d["usd-coin"].usd,
    solNgn: d.solana.ngn, solUsd: d.solana.usd,
    usdcNgn24h: d["usd-coin"].ngn_24h_change, updatedAt: d["usd-coin"].last_updated_at, plan: PLAN,
  };
}

/** Daily USDC/NGN closes for the last `days` days. */
export async function getHistory(days: number): Promise<[number, number][]> {
  const d = Math.min(Math.max(1, Math.round(days)), MAX_HISTORY_DAYS);
  const r = await cg<{ prices: [number, number][] }>(
    `/coins/usd-coin/market_chart?vs_currency=ngn&days=${d}&interval=daily`, 3_600_000
  );
  return r.prices;
}

/** USDC/NGN over an exact window (used to price contributions at the moment they were made). */
export async function getRange(from: number, to: number): Promise<[number, number][]> {
  // Round the window so repeat visits hit the cache.
  const f = Math.floor(from / 300) * 300 - 3600;
  const t = Math.ceil(to / 300) * 300;
  const r = await cg<{ prices: [number, number][] }>(
    `/coins/usd-coin/market_chart/range?vs_currency=ngn&from=${f}&to=${t}`, 300_000
  );
  return r.prices;
}
