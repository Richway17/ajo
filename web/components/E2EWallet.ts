// Test-only wallet used to capture screenshots and run end-to-end checks in a
// headless browser. Only loaded when NEXT_PUBLIC_E2E=1; never enabled in a deploy.
import { BaseSignerWalletAdapter, WalletName, WalletReadyState } from "@solana/wallet-adapter-base";
import { Keypair, PublicKey, Transaction, VersionedTransaction } from "@solana/web3.js";

export class E2EWalletAdapter extends BaseSignerWalletAdapter {
  name = "Test wallet" as WalletName<"Test wallet">;
  url = "https://localhost";
  icon = "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAzMiAzMiI+PHJlY3Qgd2lkdGg9IjMyIiBoZWlnaHQ9IjMyIiByeD0iOCIgZmlsbD0iIzNEREM5NyIvPjwvc3ZnPg==";
  readyState = WalletReadyState.Loadable;
  supportedTransactionVersions = new Set(["legacy", 0] as const);
  private kp: Keypair | null = null;
  get publicKey(): PublicKey | null { return this.kp?.publicKey ?? null; }
  get connecting() { return false; }
  async connect() {
    const s = localStorage.getItem("ajo-e2e-secret");
    if (!s) throw new Error("no e2e secret");
    this.kp = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(s)));
    this.emit("connect", this.kp.publicKey);
  }
  async disconnect() { this.kp = null; this.emit("disconnect"); }
  async signTransaction<T extends Transaction | VersionedTransaction>(tx: T): Promise<T> {
    if (!this.kp) throw new Error("not connected");
    const d = Number(localStorage.getItem("ajo-e2e-delay") || 0); // demo recording: mimic the time a person takes to approve
    if (d) await new Promise((r) => setTimeout(r, d));
    if (tx instanceof VersionedTransaction) tx.sign([this.kp]); else tx.partialSign(this.kp);
    return tx;
  }
}
