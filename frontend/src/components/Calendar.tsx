import type { DayStatus, Progress } from "../api";
import { parseDate } from "../api";
import { BackIcon, ForwardIcon } from "./Icons";

type Day = Progress["days"][number];

const LABEL: Record<DayStatus, string> = {
  done: "done",
  missed: "missed",
  excused: "excused",
  pending: "not yet",
  future: "",
  before_start: "before start",
  none: "",
};

/** Days that count toward "x of y": everything up to today, except rest days and days with nothing due. */
export function monthStats(days: Day[]) {
  let done = 0;
  let counted = 0;
  let run = 0;
  let best = 0;
  for (const d of days) {
    if (d.status === "done") {
      done++;
      counted++;
      run++;
      best = Math.max(best, run);
    } else if (d.status === "missed") {
      counted++;
      run = 0;
    } else if (d.status === "pending") {
      counted++;
    }
    // excused / none / future / before_start: neither count nor break the run
  }
  return { done, counted, best };
}

/** One circle per day: filled = done, grey ring = missed, dashed ember = still open. */
function DayCell({ day }: { day: Day }) {
  const n = parseDate(day.date).getDate();
  const base = "flex h-[38px] w-[38px] items-center justify-center rounded-full text-sm";
  switch (day.status) {
    case "done":
      return <div className={`${base} bg-ink font-semibold text-white`}>{n}</div>;
    case "missed":
      return <div className={`${base} border-[1.5px] border-field text-faint`}>{n}</div>;
    case "pending":
      return <div className={`${base} border-2 border-dashed border-ember font-bold text-ember`}>{n}</div>;
    case "excused":
      return <div className={`${base} bg-chip text-muted`}>{n}</div>;
    case "none":
      return <div className={`${base} text-muted`}>{n}</div>;
    default: // future, before_start
      return <div className={`${base} text-[#8A857B]`}>{n}</div>;
  }
}

/** Design E: the month card. Weeks start on Monday, like the rest of the designs. */
export function Calendar({
  progress,
  onPrev,
  onNext,
  canNext,
  onDayClick,
}: {
  progress: Progress;
  onPrev: () => void;
  onNext: () => void;
  canNext: boolean;
  onDayClick?: (day: Day) => void;
}) {
  const first = parseDate(progress.days[0].date);
  const lead = (first.getDay() + 6) % 7; // Monday = 0
  const monthName = first.toLocaleDateString(undefined, { month: "long", year: "numeric" });
  const hasExcused = progress.days.some((d) => d.status === "excused");
  const navBtn =
    "flex h-11 w-11 items-center justify-center rounded-full border border-line bg-white active:bg-chip disabled:opacity-30";

  return (
    <section className="flex flex-col gap-3.5 rounded-[20px] border border-line bg-white p-4">
      <div className="flex items-center justify-between">
        <button type="button" onClick={onPrev} className={navBtn} aria-label="Previous month">
          <BackIcon size={18} />
        </button>
        <div className="min-w-0 px-2 text-center">
          <h2 className="font-display text-xl font-semibold">{monthName}</h2>
          <div className="truncate text-[13px] text-muted">{progress.habit.title}</div>
        </div>
        <button type="button" onClick={onNext} disabled={!canNext} className={navBtn} aria-label="Next month">
          <ForwardIcon size={18} />
        </button>
      </div>

      <div className="grid grid-cols-7 gap-1.5">
        {["M", "T", "W", "T", "F", "S", "S"].map((w, i) => (
          <div key={i} className="text-center text-xs font-semibold text-faint" aria-hidden="true">
            {w}
          </div>
        ))}
        {Array.from({ length: lead }).map((_, i) => (
          <div key={`lead-${i}`} />
        ))}
        {progress.days.map((day) => {
          const clickable = onDayClick && day.status !== "future" && day.status !== "before_start";
          const date = parseDate(day.date).toLocaleDateString(undefined, { month: "long", day: "numeric" });
          const aria = `${date}${LABEL[day.status] ? `: ${LABEL[day.status]}` : ""}`;
          return (
            <div key={day.date} className="flex h-10 items-center justify-center">
              {clickable ? (
                <button type="button" onClick={() => onDayClick(day)} aria-label={aria} className="rounded-full active:scale-95">
                  <DayCell day={day} />
                </button>
              ) : (
                <div aria-label={aria}>
                  <DayCell day={day} />
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs text-muted">
        <Legend cls="bg-ink" label="Done" />
        <Legend cls="border-[1.5px] border-field" label="Missed" />
        {hasExcused && <Legend cls="bg-chip" label="Rest day" />}
        <Legend cls="border-2 border-dashed border-ember" label="Today" />
      </div>
    </section>
  );
}

function Legend({ cls, label }: { cls: string; label: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className={`inline-block h-3 w-3 rounded-full ${cls}`} aria-hidden="true" />
      {label}
    </span>
  );
}
