"use client";

import { PieChart } from "@mui/x-charts/PieChart";
import type { Attendance, Availability, Participant } from "@/api/events";
import { EmptyState } from "../club/Resource";

const replies: { id: Availability | "none"; label: string; color: string }[] = [
  { id: "AVAILABLE", label: "Přijdou", color: "#21694f" },
  { id: "UNAVAILABLE", label: "Nepřijdou", color: "#bf514e" },
  { id: "UNKNOWN", label: "Zatím neví", color: "#bb790d" },
  { id: "none", label: "Bez odpovědi", color: "#8a9b91" },
];

const attendance: { id: Attendance | "none"; label: string; color: string }[] = [
  { id: "PRESENT", label: "Přítomni", color: "#21694f" },
  { id: "LATE", label: "Přišli pozdě", color: "#bb790d" },
  { id: "ABSENT", label: "Nepřítomni", color: "#bf514e" },
  { id: "EXCUSED", label: "Omluveni", color: "#39728e" },
  { id: "none", label: "Bez záznamu", color: "#8a9b91" },
];

export function TrainingAttendance({ participants, started }: { participants: Participant[]; started: boolean }) {
  const counts = new Map<string, number>();
  for (const participant of participants) {
    if (participant.withdrawn) continue;
    const key = (started ? participant.attendance : participant.availability) ?? "none";
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  if (!counts.size) return <EmptyState>Trénink zatím nemá žádné účastníky.</EmptyState>;

  const items = (started ? attendance : replies).map((item) => ({ ...item, value: counts.get(item.id) ?? 0 }));
  const label = started ? "Evidovaná docházka" : "Odpovědi na trénink";
  return <div className="training-overview">
    <figure className="training-chart" aria-label={label}>
      <PieChart height={182} hideLegend skipAnimation
        series={[{ data: items.filter((item) => item.value > 0), innerRadius: 52, outerRadius: 80, paddingAngle: 2, cornerRadius: 3 }]} />
    </figure>
    <dl className="training-chart-legend" aria-label={label}>
      {items.map(({ id, color, label: caption, value }) => <div key={id}>
        <dt><span style={{ backgroundColor: color }} aria-hidden="true" />{caption}</dt>
        <dd>{value}</dd>
      </div>)}
    </dl>
  </div>;
}
