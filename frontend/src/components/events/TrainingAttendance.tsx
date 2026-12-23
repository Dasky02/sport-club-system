"use client";

import type { Attendance, Participant } from "@/api/events";

const attendance: { id: Attendance | "none"; label: string; color: string }[] = [
  { id: "PRESENT", label: "Přítomni", color: "#21694f" },
  { id: "LATE", label: "Přišli pozdě", color: "#bb790d" },
  { id: "ABSENT", label: "Nepřítomni", color: "#bf514e" },
  { id: "EXCUSED", label: "Omluveni", color: "#39728e" },
  { id: "none", label: "Bez záznamu", color: "#8a9b91" },
];

export function TrainingAttendance({ participants }: { participants: Participant[] }) {
  const counts = new Map<string, number>();
  for (const participant of participants) {
    if (participant.withdrawn) continue;
    const key = participant.attendance ?? "none";
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  if (!counts.size) return <p className="subtle training-empty">Trénink zatím nemá žádné účastníky.</p>;

  const items = attendance.map((item) => ({ ...item, value: counts.get(item.id) ?? 0 }));
  const label = "Evidovaná docházka";
  return <dl className="training-counts" aria-label={label}>
    {items.map(({ id, color, label: caption, value }) => <div key={id}>
      <dt><span style={{ backgroundColor: color }} aria-hidden="true" />{caption}</dt>
      <dd>{value}</dd>
    </div>)}
  </dl>;
}
