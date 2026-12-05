import "server-only";
import { fetchCircle } from "./ajo";
import { connection } from "./server-chain";
import { getRates } from "./coingecko";
import { naira, toUsdc, usd } from "./format";

/** Everything a pay link needs to describe itself: who's due, how much in naira, and to whom. */
export async function payInfo(id: string) {
  const c = await fetchCircle(connection, id).catch(() => null);
  if (!c) return null;
  const rate = await getRates().then((r) => r.usdcNgn).catch(() => 0);
  const each = toUsdc(c.contribution), n = c.members.length;
  const nameAt = (i: number) => c.names[i] || `Seat ${i + 1}`;
  return {
    c, rate, each,
    eachNgn: rate ? naira(each * rate) : usd(each),
    potNgn: rate ? naira(each * n * rate) : usd(each * n),
    round: c.currentRound + 1, n,
    recipient: c.status === "active" ? nameAt(c.currentRound) : "",
    paid: c.paid.filter(Boolean).length,
  };
}
