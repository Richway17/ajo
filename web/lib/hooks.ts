"use client";
import { useCallback, useEffect, useState } from "react";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { getAssociatedTokenAddressSync } from "@solana/spl-token";
import { CircleView, fetchAllCircles, fetchCircle, usdcMint } from "./ajo";

export interface Rates { usdcNgn: number; solNgn: number; usdcNgn24h: number; updatedAt: number; plan: string }

// One shared rate snapshot for the whole page: every amount on screen uses the same number.
let rateSnap: Rates | null = null;
const rateSubs = new Set<() => void>();
let rateTimer: ReturnType<typeof setInterval> | null = null;
function loadRates() {
  fetch("/api/cg?kind=rates").then((r) => r.json()).then((d) => { if (!d.error) { rateSnap = d; rateSubs.forEach((f) => f()); } }).catch(() => {});
}
export function useRates() {
  const [, force] = useState(0);
  useEffect(() => {
    const f = () => force((x) => x + 1);
    rateSubs.add(f);
    if (!rateTimer) { loadRates(); rateTimer = setInterval(loadRates, 60_000); }
    return () => { rateSubs.delete(f); if (!rateSubs.size && rateTimer) { clearInterval(rateTimer); rateTimer = null; } };
  }, []);
  return rateSnap;
}

export function useNow(ms = 1000) {
  const [now, setNow] = useState(() => Date.now() / 1000);
  useEffect(() => { const t = setInterval(() => setNow(Date.now() / 1000), ms); return () => clearInterval(t); }, [ms]);
  return now;
}

export function useCircle(address: string) {
  const { connection } = useConnection();
  const [circle, setCircle] = useState<CircleView | null | undefined>(undefined);
  const reload = useCallback(() => fetchCircle(connection, address).then(setCircle).catch(() => setCircle(null)), [connection, address]);
  useEffect(() => { reload(); const t = setInterval(reload, 6000); return () => clearInterval(t); }, [reload]);
  return { circle, reload };
}

/** A circle is healthy if its current round is still on time, or it's a recent circle filling its seats. */
export function isHealthy(c: CircleView, now = Date.now() / 1000) {
  if (c.status === "active") return now <= c.roundDue;
  if (c.status === "forming") return c.joined.filter(Boolean).length > 1 && now - c.createdAt < 21 * 86400;
  return false;
}

/** Circles worth showing: mine (healthy first), plus up to 3 healthy public ones, one per name. Stalled demos stay hidden. */
export function pickCircles(all: CircleView[], me?: string) {
  const now = Date.now() / 1000;
  const isMine = (c: CircleView) => !!me && c.members.includes(me);
  const mine = all.filter(isMine).sort((a, b) => Number(isHealthy(b, now)) - Number(isHealthy(a, now)) || b.createdAt - a.createdAt).slice(0, 6);
  const seen = new Set<string>();
  const live = all
    .filter((c) => !isMine(c) && isHealthy(c, now) && c.roundSecs >= 86400)
    .filter((c) => { const k = c.name.trim().toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; })
    .slice(0, 3);
  return { mine, live };
}

export function useCircles() {
  const { connection } = useConnection();
  const [circles, setCircles] = useState<CircleView[] | null>(null);
  useEffect(() => { fetchAllCircles(connection).then(setCircles).catch(() => setCircles([])); }, [connection]);
  return circles;
}

// Shared test-USDC balance: the header, faucet buttons and pay buttons all see the same value.
const balSubs = new Set<() => void>();
let balSnap: { owner: string; bal: number | null } = { owner: "", bal: null };
export const refreshBalance = () => window.dispatchEvent(new Event("ajo:balance"));
export function useUsdcBalance() {
  const { connection } = useConnection();
  const { publicKey } = useWallet();
  const [, force] = useState(0);
  const owner = publicKey?.toBase58() || "";
  const reload = useCallback(async () => {
    if (!publicKey) return;
    let v = 0;
    try { v = Number((await connection.getTokenAccountBalance(getAssociatedTokenAddressSync(usdcMint(), publicKey))).value.amount); } catch { v = 0; }
    balSnap = { owner: publicKey.toBase58(), bal: v };
    balSubs.forEach((f) => f());
  }, [connection, publicKey]);
  useEffect(() => {
    const f = () => force((x) => x + 1);
    balSubs.add(f);
    if (balSnap.owner !== owner) reload();
    const onEvt = () => reload();
    window.addEventListener("ajo:balance", onEvt);
    return () => { balSubs.delete(f); window.removeEventListener("ajo:balance", onEvt); };
  }, [owner, reload]);
  return { bal: owner && balSnap.owner === owner ? balSnap.bal : null, reload: refreshBalance };
}

export function useHistory(days: number) {
  const [data, setData] = useState<{ points: [number, number][]; maxDays: number } | null>(null);
  useEffect(() => {
    fetch(`/api/cg?kind=history&days=${days}`).then((r) => r.json()).then((d) => !d.error && setData(d)).catch(() => {});
  }, [days]);
  return data;
}
