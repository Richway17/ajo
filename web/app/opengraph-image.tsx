import { ImageResponse } from "next/og";
import { ogFonts } from "@/lib/og-fonts";

export const runtime = "nodejs";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "Ajo: the savings circle nobody can run off with";

export default async function Image() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "center", padding: 80, fontFamily: "Jakarta, JakartaExt", color: "#fff",
        background: "radial-gradient(900px 500px at 85% 0%, rgba(47,107,255,.45), transparent 70%), linear-gradient(180deg, #0a0d16, #07080a)" }}>
        <div style={{ fontSize: 40, fontWeight: 800, color: "#a9c2ff" }}>ajo</div>
        <div style={{ fontSize: 96, fontWeight: 800, letterSpacing: -4, lineHeight: 1.05, marginTop: 20, display: "flex", flexDirection: "column" }}><span>The ajo nobody</span><span>can run off with.</span></div>
        <div style={{ fontSize: 32, fontWeight: 600, color: "#c9ced8", marginTop: 30 }}>Rotating savings on Solana · fees covered · every amount in naira</div>
      </div>
    ),
    { ...size, fonts: await ogFonts() }
  );
}
