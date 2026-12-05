"use client";
import { ReactNode, useMemo } from "react";
import { ConnectionProvider, WalletProvider } from "@solana/wallet-adapter-react";
import { WalletModalProvider } from "@solana/wallet-adapter-react-ui";
import {
  registerMwa, createDefaultAuthorizationCache, createDefaultChainSelector, createDefaultWalletNotFoundHandler,
} from "@solana-mobile/wallet-standard-mobile";
import type { Adapter } from "@solana/wallet-adapter-base";
import { RPC_URL, CLUSTER } from "@/lib/config";
import { E2EWalletAdapter } from "./E2EWallet";
import { ToastProvider } from "./ui";
import "@solana/wallet-adapter-react-ui/styles.css";

if (typeof window !== "undefined") {
  // Mobile Wallet Adapter: lets Android Chrome users sign with Phantom, Solflare or Seed Vault.
  registerMwa({
    appIdentity: { name: "Ajo", uri: window.location.origin, icon: "/icon.svg" },
    authorizationCache: createDefaultAuthorizationCache(),
    chains: [CLUSTER === "mainnet" ? "solana:mainnet" : "solana:devnet"],
    chainSelector: createDefaultChainSelector(),
    onWalletNotFound: createDefaultWalletNotFoundHandler(),
  });
}

export function Providers({ children }: { children: ReactNode }) {
  const wallets = useMemo<Adapter[]>(() => (process.env.NEXT_PUBLIC_E2E === "1" ? [new E2EWalletAdapter()] : []), []);
  return (
    <ConnectionProvider endpoint={RPC_URL} config={{ commitment: "confirmed" }}>
      <WalletProvider wallets={wallets} autoConnect>
        <WalletModalProvider><ToastProvider>{children}</ToastProvider></WalletModalProvider>
      </WalletProvider>
    </ConnectionProvider>
  );
}
