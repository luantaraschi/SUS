import type { Metadata } from "next";
import { PacksScreen } from "@/features/account/PacksScreen";

export const metadata: Metadata = {
  title: "Seus pacotes",
  description: "Monte pacotes de palavras e perguntas com a cara da sua turma. É só colar uma lista.",
};

export default function PacksPage() {
  return <PacksScreen />;
}
