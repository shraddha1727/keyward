import type { Metadata } from "next";
import { ShareView } from "@/components/share-view";

export const metadata: Metadata = { title: "Shared item", referrer: "no-referrer" };

export default function SharePage() {
  return <ShareView />;
}
