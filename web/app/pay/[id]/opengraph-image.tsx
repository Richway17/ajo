import { ImageResponse } from "next/og";
import { payInfo } from "@/lib/server-circle";
import { ogFonts } from "@/lib/og-fonts";

export const runtime = "nodejs";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "Ajo pay-your-share link";

export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const p = await payInfo(id);
  const fonts = await ogFonts();
  const name = p?.c.name ?? "Ajo";
  const active = p?.c.status === "active";
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: 72, fontFamily: "Jakarta, JakartaExt", color: "#fff",
        background: "radial-gradient(900px 500px at 85% 0%, rgba(47,107,255,.45), transparent 70%), linear-gradient(180deg, #0a0d16, #07080a)" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
            <div style={{ width: 60, height: 60, borderRadius: 18, background: "linear-gradient(135deg,#5b8cff,#2a5ef0)", display: "flex", alignItems: "center", justifyContent: "center" }}>
              <div style={{ width: 30, height: 30, borderRadius: 30, border: "5px solid #fff", display: "flex" }} />
            </div>
            <div style={{ fontSize: 40, fontWeight: 800, letterSpacing: -1 }}>ajo</div>
          </div>
          <div style={{ display: "flex", fontSize: 26, fontWeight: 800, color: "#a9c2ff", background: "rgba(47,107,255,.18)", border: "2px solid rgba(77,130,255,.5)", borderRadius: 999, padding: "10px 26px" }}>
            {active ? `Round ${p!.round} of ${p!.n}` : "Savings circle"}
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ fontSize: 34, fontWeight: 600, color: "#c9ced8" }}>{`Pay your share · ${name}`}</div>
          <div style={{ fontSize: 150, fontWeight: 800, letterSpacing: -6, lineHeight: 1.05, marginTop: 8 }}>{p ? p.eachNgn : "₦"}</div>
          {active && <div style={{ fontSize: 34, fontWeight: 600, color: "#c9ced8", marginTop: 6 }}>{`The ${p!.potNgn} pot goes to ${p!.recipient} · ${p!.paid} of ${p!.n} paid`}</div>}
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 26, fontWeight: 600, color: "#a3aab7" }}>
          <div style={{ display: "flex" }}>Onchain vault · Fees covered · Solana devnet</div>
          <div style={{ display: "flex" }}>Naira rate by CoinGecko</div>
        </div>
      </div>
    ),
    { ...size, fonts }
  );
}
