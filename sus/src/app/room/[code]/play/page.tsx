import { permanentRedirect } from "next/navigation";

/** The match used to live here. Old links and open tabs still work. */
export default async function PlayPage({ params }: { params: Promise<{ code: string }> }) {
  permanentRedirect(`/room/${(await params).code}`);
}
