import { notFound } from "next/navigation";
import { AccessGate } from "@/components/AccessGate";
import { EventDetail } from "@/components/events/EventDetail";
import { calendarQuery, type CalendarLocation } from "@/components/events/calendarLocation";

export const metadata = { title: "Detail akce" };

export default async function EventPage({ params, searchParams }: {
  params: Promise<{ eventId: string }>; searchParams: Promise<CalendarLocation>;
}) {
  const { eventId } = await params;
  if (!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(eventId)) notFound();
  return <AccessGate completeProfile><EventDetail id={eventId} returnQuery={calendarQuery(await searchParams)} /></AccessGate>;
}
