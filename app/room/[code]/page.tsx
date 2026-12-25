import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { RoomScreen } from "@/components/auction/RoomScreen";
import { isCode, typeCode } from "@/lib/net/text";

export async function generateMetadata({ params }: PageProps<"/room/[code]">): Promise<Metadata> {
  const code = typeCode((await params).code);
  return {
    title: `Room ${code}`,
    description: "You have a table at a live player auction. Open the link, pick a franchise and start bidding.",
    robots: { index: false },
    openGraph: { title: "You are invited to the auction", description: `Room ${code}. Pick a franchise and bid live for real IPL players.` },
  };
}

export default async function RoomPage({ params }: PageProps<"/room/[code]">) {
  const raw = (await params).code;
  const code = typeCode(raw);
  if (code !== raw && isCode(code)) redirect(`/room/${code}`);
  return <RoomScreen code={isCode(code) ? code : raw.slice(0, 12).toUpperCase()} />;
}
