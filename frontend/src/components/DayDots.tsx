import type { DayStatus, RecentDay } from "../api";
import { parseDate } from "../api";
import { CheckIcon } from "./Icons";

const LETTER = ["S", "M", "T", "W", "T", "F", "S"];
const WORD: Partial<Record<DayStatus, string>> = {
  done: "done",
  missed: "missed",
  excused: "excused",
  pending: "not yet",
  none: "no check-in",
  before_start: "before start",
};

/** One day as a dot: filled = done, grey ring = missed, dashed ember = still open today. */
function Dot({ status, big }: { status: DayStatus; big: boolean }) {
  const size = big ? "h-8 w-8" : "h-5 w-5";
  if (status === "done")
    return (
      <div className={`${size} flex items-center justify-center rounded-full bg-ink text-white`}>
        {big && <CheckIcon size={16} strokeWidth={3} />}
      </div>
    );
  if (status === "pending") return <div className={`${size} rounded-full border-2 border-dashed border-ember`} />;
  if (status === "excused") return <div className={`${size} rounded-full bg-chip`} />;
  if (status === "missed") return <div className={`${size} rounded-full border-2 border-ring`} />;
  // weekly "none", before_start, future: just a faint outline so the row keeps its rhythm
  return <div className={`${size} rounded-full border-2 border-line`} />;
}

export function DayDots({ days, big = false, label }: { days: RecentDay[]; big?: boolean; label: string }) {
  return (
    <ul className={big ? "grid grid-cols-7 gap-1" : "flex gap-1.5"} aria-label={label}>
      {days.map((d) => {
        const date = parseDate(d.date);
        return (
          <li
            key={d.date}
            className={`flex flex-col items-center ${big ? "gap-1.5" : "gap-[3px]"}`}
            aria-label={`${date.toLocaleDateString(undefined, { weekday: "long" })}: ${WORD[d.status] ?? ""}`}
          >
            <Dot status={d.status} big={big} />
            <span className={big ? "text-xs font-medium text-muted" : "text-[10px] text-faint"} aria-hidden="true">
              {LETTER[date.getDay()]}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
