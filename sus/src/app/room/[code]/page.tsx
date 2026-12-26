import type { Metadata } from "next";
import { Room } from "@/game/Room";

type Props = { params: Promise<{ code: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const code = (await params).code.toUpperCase().slice(0, 4);
  return {
    title: `Sala ${code}`,
    description: "Escolha seu boneco e entre na mesa. Alguém aqui está mentindo.",
    robots: { index: false },
  };
}

export default async function RoomPage({ params }: Props) {
  return <Room code={(await params).code.toUpperCase()} />;
}
