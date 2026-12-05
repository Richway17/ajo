import { NextRequest, NextResponse } from "next/server";
import { getHistory, getRange, getRates, MAX_HISTORY_DAYS, PLAN_NAME } from "@/lib/coingecko";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams;
  try {
    switch (q.get("kind")) {
      case "rates":
        return NextResponse.json(await getRates());
      case "history": {
        const days = Number(q.get("days") || 365);
        return NextResponse.json({ points: await getHistory(days), maxDays: MAX_HISTORY_DAYS, plan: PLAN_NAME });
      }
      case "range": {
        const from = Number(q.get("from")), to = Number(q.get("to"));
        if (!from || !to || to <= from) return NextResponse.json({ error: "bad range" }, { status: 400 });
        return NextResponse.json({ points: await getRange(from, to) });
      }
      default:
        return NextResponse.json({ error: "unknown kind" }, { status: 400 });
    }
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
}
