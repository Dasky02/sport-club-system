import type { Metadata } from "next";
import { StatisticDefinitions } from "@/components/club/StatisticDefinitions";

export const metadata: Metadata = { title: "Definice statistik" };
export default function Page() { return <StatisticDefinitions />; }
