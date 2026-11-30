import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CompetitionStandings } from "@/components/club/CompetitionStandings";

export const metadata: Metadata = { title: "Pořadí soutěže" };

export default async function Page({ params }: { params: Promise<{ competitionSeasonId: string }> }) {
  const { competitionSeasonId } = await params;
  if (!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(competitionSeasonId)) notFound();
  return <CompetitionStandings id={competitionSeasonId} />;
}
