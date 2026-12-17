import { AccessGate } from "@/components/AccessGate";
import { NewEvent } from "@/components/events/EventForm";
import { calendarQuery, type CalendarLocation } from "@/components/events/calendarLocation";

export const metadata = { title: "Nová akce" };

export default async function NewEventPage({ searchParams }: { searchParams: Promise<CalendarLocation> }) {
  const location = await searchParams;
  return <AccessGate completeProfile standardAccount><NewEvent
    initialTeamId={typeof location.team === "string" ? location.team : undefined}
    returnQuery={location.month ? calendarQuery(location) : ""} /></AccessGate>;
}
