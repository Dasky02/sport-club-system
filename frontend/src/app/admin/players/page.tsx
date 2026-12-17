import type { Metadata } from "next";
import { PlayersManager } from "@/components/club/PlayersManager";
export const metadata: Metadata = { title: "Správa hráčů" };
export default async function Page({ searchParams }: { searchParams: Promise<{ zobrazeni?: string }> }) {
  const { zobrazeni } = await searchParams;
  return <PlayersManager showPersons={zobrazeni === "osoby"} />;
}
