import type { Progress } from "../api";
import { parseDate } from "../api";

export function WeeklyMinutes({ weeks, target }: { weeks: Progress["weekly_minutes"]; target?: number | null }) {
  const max = Math.max(1, ...weeks.map((w) => w.minutes));
  if (weeks.every((w) => w.minutes === 0)) {
    return (
      <p className="text-base text-muted">
        No minutes logged yet. After checking in, tap how long it took and it shows up here.
      </p>
    );
  }
  return (
    <div>
      <div className="flex h-36 items-end gap-2" role="img" aria-label="Minutes per week, last 8 weeks">
        {weeks.map((w) => (
          <div key={w.week_start} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
            <span className="text-xs font-semibold text-muted">{w.minutes || ""}</span>
            <div
              className="w-full rounded-t-lg bg-ink"
              style={{ height: `${Math.max(w.minutes ? 4 : 0, (w.minutes / max) * 100)}%` }}
            />
          </div>
        ))}
      </div>
      <div className="mt-1 flex gap-2">
        {weeks.map((w) => (
          <span key={w.week_start} className="flex-1 text-center text-xs text-muted">
            {parseDate(w.week_start).toLocaleDateString(undefined, { month: "numeric", day: "numeric" })}
          </span>
        ))}
      </div>
      {target ? <p className="mt-2 text-sm text-muted">Goal: {target} min per check-in</p> : null}
    </div>
  );
}
