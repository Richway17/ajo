import type { Metadata } from "next";
import { payInfo } from "@/lib/server-circle";
import { PayView } from "./PayView";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const p = await payInfo(id);
  if (!p) return { title: "Ajo pay link" };
  const title = `Pay your ${p.eachNgn} · ${p.c.name}`;
  const description = p.c.status === "active"
    ? `Round ${p.round} of ${p.n}. The ${p.potNgn} pot goes to ${p.recipient}. Tap to pay your share with your wallet; fees are covered.`
    : `${p.c.name} on Ajo, a savings circle on Solana.`;
  return { title, description, openGraph: { title, description, type: "website" }, twitter: { card: "summary_large_image", title, description } };
}

export default async function PayPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <PayView id={id} />;
}
