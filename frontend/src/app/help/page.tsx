import type { Metadata } from "next";
import { Help } from "./Help";

export const metadata: Metadata = { title: "Nápověda" };

export default function HelpPage() {
  return <Help />;
}
