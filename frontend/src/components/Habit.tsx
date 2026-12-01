import type { DayKind, HabitKey } from "../api";
import { BookIcon, CheckIcon, DropIcon, SparkIcon, WalkIcon } from "./Icons";

export function HabitIcon({ habit, size = 20, className }: { habit: HabitKey; size?: number; className?: string }) {
  const Icon = ({ walk: WalkIcon, reading: BookIcon, water: DropIcon } as Record<string, typeof WalkIcon>)[habit] ?? SparkIcon; // custom habits get the spark
  return <Icon size={size} className={className} />;
}

const KIND_TEXT: Record<DayKind, string> = { done: "done", rest: "rest day", missed: "missed", pending: "not yet" };

/**
 * The row of 7 dots from the design.
 * Filled = done, outline = missed, dashed ember = today, not yet.
 */
export function WeekDots({ days, big = false, mini = false }: { days: { date: string; label: string; kind: DayKind }[]; big?: boolean; mini?: boolean }) {
  const dot = big ? "h-8 w-8" : "h-5 w-5";
  if (mini) {
    // Board H's habit rows: small dots, no day letters.
    const summary = days.map((d) => `${new Date(`${d.date}T12:00:00`).toLocaleDateString(undefined, { weekday: "long" })} ${KIND_TEXT[d.kind]}`).join(", ");
    return (
      <div role="img" aria-label={`Last 7 days: ${summary}`} className="flex gap-1">
        {days.map((d) => (
          <div
            key={d.date}
            aria-hidden="true"
            className={`h-3 w-3 rounded-full ${
              d.kind === "done" ? "bg-done" : d.kind === "rest" ? "bg-chip" : d.kind === "pending" ? "border-[1.5px] border-dashed border-ember" : "border-[1.5px] border-ring"
            }`}
          />
        ))}
      </div>
    );
  }
  const summary = days.map((d) => `${new Date(`${d.date}T12:00:00`).toLocaleDateString(undefined, { weekday: "long" })} ${KIND_TEXT[d.kind]}`).join(", ");
  return (
    <div role="img" aria-label={`Last 7 days: ${summary}`} className={big ? "grid grid-cols-7 gap-1" : "flex gap-1.5"}>
      {days.map((d) => (
        <div key={d.date} className={`flex flex-col items-center ${big ? "gap-1.5" : "gap-[3px]"}`} aria-hidden="true">
          {d.kind === "done" && (
            <div className={`${dot} flex items-center justify-center rounded-full bg-done text-on-done`}>{big && <CheckIcon size={16} strokeWidth={3} />}</div>
          )}
          {d.kind === "rest" && (
            <div className={`${dot} flex items-center justify-center rounded-full bg-chip font-semibold text-muted ${big ? "text-[13px]" : "text-[9px]"}`}>z</div>
          )}
          {d.kind === "missed" && <div className={`${dot} rounded-full border-2 border-ring`} />}
          {d.kind === "pending" && <div className={`${dot} rounded-full border-2 border-dashed border-ember`} />}
          <span className={big ? "text-[12px] font-medium text-muted" : "text-[10px] text-faint"}>{d.label}</span>
        </div>
      ))}
    </div>
  );
}
