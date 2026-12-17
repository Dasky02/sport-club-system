import type { Metadata } from "next";
import { Help } from "../Help";

export const metadata: Metadata = { title: "Nápověda" };

export default async function HelpTopicPage({ params }: { params: Promise<{ topic: string }> }) {
  const { topic } = await params;
  return <Help topic={topic} />;
}
