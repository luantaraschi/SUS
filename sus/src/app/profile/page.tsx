import type { Metadata } from "next";
import { ProfileScreen } from "@/features/account/ProfileScreen";

export const metadata: Metadata = {
  title: "Seu camarim",
  description: "Seu nome, seu boneco, sua foto e as partidas que você já jogou.",
};

export default function ProfilePage() {
  return <ProfileScreen />;
}
