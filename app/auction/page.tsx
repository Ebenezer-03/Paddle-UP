import type { Metadata } from "next";
import { SoloScreen } from "@/components/auction/SoloScreen";

export const metadata: Metadata = {
  title: "The auction",
  robots: { index: false },
};

export default function AuctionPage() {
  return <SoloScreen />;
}
