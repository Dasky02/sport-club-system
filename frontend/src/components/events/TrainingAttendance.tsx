"use client";

import type { Attendance, Participant } from "@/api/events";

const attendance: { id: Attendance | "none"; label: string; color: string }[] = [
  { id: "PRESENT", label: "Přítomni", color: "#21694f" },
  { id: "LATE", label: "Přišli pozdě", color: "#bb790d" },
  { id: "ABSENT", label: "Nepřítomni", color: "#bf514e" },
  { id: "EXCUSED", label: "Omluveni", color: "#39728e" },
  { id: "none", label: "Bez záznamu", color: "#8a9b91" },
];

const replies = [
  { id: "AVAILABLE", label: "Mohou", color: "#21694f" },
  { id: "UNAVAILABLE", label: "Nemohou", color: "#b84944" },
  { id: "UNKNOWN", label: "Zatím nevědí", color: "#bd790c" },
  { id: "none", label: "Bez odpovědi", color: "#93a39c" },
];

export function AvailabilityChart({ participants }: { participants: Participant[] }) {
  const active = participants.filter(player => !player.withdrawn);
  const items = replies.map(item => ({ ...item,
    count: active.filter(player => (player.availability ?? "none") === item.id).length,
  }));
  if (!active.length) return null;
  return <div className="reply-chart">
    <div className="reply-chart-track" aria-hidden="true">
      {items.map(item => item.count > 0 && <span key={item.id} style={{ flex: item.count, backgroundColor: item.color }} />)}
    </div>
    <dl className="training-counts" aria-label="Odpovědi před akcí">
      {items.map(item => <div key={item.id}>
        <dt><span style={{ backgroundColor: item.color }} aria-hidden="true" />{item.label}</dt>
        <dd>{item.count}</dd>
      </div>)}
    </dl>
  </div>;
}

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
