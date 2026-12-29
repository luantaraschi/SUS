import type { Metadata } from "next";
import { Room } from "@/game/Room";
import { readHubCode } from "@/lib/hub";

type Props = {
  params: Promise<{ code: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const code = (await params).code.toUpperCase().slice(0, 4);
  return {
    title: `Sala ${code}`,
    description: "Escolha seu boneco e entre na mesa. Alguém aqui está mentindo.",
    robots: { index: false },
  };
}

/** `?hub=PPVD&nome=Luan` comes with friends sent by the hub. */
export default async function RoomPage({ params, searchParams }: Props) {
  const [{ code }, { hub, nome }] = await Promise.all([params, searchParams]);
  const hubCode = readHubCode(hub);
  return <Room code={code.toUpperCase()} hub={hubCode} nickname={hubCode && typeof nome === "string" ? nome : null} />;
}
