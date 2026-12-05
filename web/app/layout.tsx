import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import { Providers } from "@/components/Providers";
import { Header } from "@/components/Header";
import { SITE_URL } from "@/lib/config";
import "./globals.css";

// latin-ext carries the ₦ glyph; latin carries tabular figures.
const jakarta = Plus_Jakarta_Sans({ subsets: ["latin", "latin-ext"], weight: ["500", "600", "700", "800"], variable: "--font-jakarta", display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: "Ajo: the savings circle nobody can run off with",
  description: "Rotating savings (ajo, esusu, thrift) on Solana. Contributions sit in a program vault and the pot pays out to whoever's turn it is. Naira prices from CoinGecko.",
  icons: { icon: "/icon.svg" },
};
export const viewport: Viewport = { themeColor: "#07080a", width: "device-width", initialScale: 1, viewportFit: "cover" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={jakarta.variable}>
      <body>
        <Providers>
          <Header />
          <main>{children}</main>
          <footer className="foot">
            <div className="wrap row between">
              <span>Runs on Solana devnet with test USDC. Not real money.</span>
              <span>Price data by <a href="https://www.coingecko.com/en/api" target="_blank" rel="noreferrer">CoinGecko</a></span>
            </div>
          </footer>
        </Providers>
      </body>
    </html>
  );
}
