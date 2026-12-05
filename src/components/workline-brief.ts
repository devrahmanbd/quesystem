import type { WorklineEvent } from "@/lib/today-schedule";

export function worklineBrief(events: WorklineEvent[]) {
  const attention = events.filter((event) => event.section === "at-risk").length;
  if (attention) return `${attention} need${attention === 1 ? "s" : ""} attention`;
  const active = events.filter((event) => event.section === "now").length;
  if (active) return `${active} in progress`;
  return events.length ? `${events.length} coming up` : "All clear";
}
