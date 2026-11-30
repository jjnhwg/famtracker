import type { ReactNode } from "react";
import type { DayStatus, Family, Progress } from "../api";
import { parseDate, scheduleText } from "../api";
import { monthStats } from "../components/Calendar";
import { BackIcon, CheckIcon, ForwardIcon } from "../components/Icons";
import { initial, secondaryBtn } from "../components/Layout";
import { WeeklyMinutes } from "../components/WeeklyMinutes";
import { DesktopShell } from "./Shell";

type Day = Progress["days"][number];

export interface PersonChip {
  id: number;
  label: string;
  streak: number;
}

const WORD: Record<DayStatus, string> = {
  done: "done",
  missed: "missed",
  excused: "rest day",
  pending: "not yet",
  future: "",
  before_start: "before start",
  none: "",
};

/** Desktop artboard "Calendar": people on the left, the month as big tiles with stats above. */
export function DesktopCalendar({
  family,
  base,
  isOwner,
  progress,
  chips,
  onPick,
  onPrev,
  onNext,
  canNext,
  onDayClick,
  onTogglePause,
  dialog,
}: {
  family: Family;
  base: string;
  isOwner: boolean;
  progress: Progress;
  chips: PersonChip[];
  onPick: (habitId: number) => void;
  onPrev: () => void;
  onNext: () => void;
  canNext: boolean;
  onDayClick?: (day: Day) => void;
  onTogglePause: () => void;
  dialog: ReactNode;
}) {
  const h = progress.habit;
  const weekly = h.frequency === "weekly";
  const stats = monthStats(progress.days);
  const first = parseDate(progress.days[0].date);
  const lead = (first.getDay() + 6) % 7; // Monday = 0
  const monthName = first.toLocaleDateString(undefined, { month: "long", year: "numeric" });
  const who = h.assigned_user_id === family.you.user_id ? "You" : h.assigned_name;

  const navBtn =
    "flex h-11 w-11 items-center justify-center rounded-full border border-field bg-white hover:bg-chip disabled:opacity-30 disabled:hover:bg-white";
  const tile = "rounded-2xl border border-line bg-white px-[18px] py-4";
  const big = "font-display text-[28px] font-semibold";

  const people =
    chips.length > 1 ? (
      <div className="flex flex-col gap-1.5" role="group" aria-label="Choose a person">
        <div className="px-1 text-xs font-semibold uppercase tracking-[0.08em] text-muted">People</div>
        {chips.map((c) => {
          const on = c.id === h.id;
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => !on && onPick(c.id)}
              aria-pressed={on}
              className={`flex min-h-12 items-center gap-2.5 rounded-xl border px-3 text-left ${
                on ? "border-ink bg-white" : "border-transparent hover:bg-chip"
              }`}
            >
              <span
                className={`flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-full text-[13px] font-semibold ${
                  on ? "bg-ink text-white" : "bg-chip"
                }`}
                aria-hidden="true"
              >
                {initial(c.label === "You" ? family.you.name : c.label)}
              </span>
              <span className={`min-w-0 flex-grow truncate text-[15px] ${on ? "font-semibold" : "font-medium"}`}>{c.label}</span>
              <span className="text-[13px] font-bold text-ember" aria-label={`streak ${c.streak}`}>
                {c.streak}
              </span>
            </button>
          );
        })}
      </div>
    ) : null;

  return (
    <DesktopShell family={family} base={base} section="calendar" sidebar={people}>
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="text-[15px] text-muted">
            {who} · {h.title}
            {weekly ? ` · ${scheduleText(h)}` : ""}
            {h.target_minutes ? ` · ${h.target_minutes} min` : ""}
            {!h.active && " · paused"}
          </div>
          <h1 className="mt-1 font-display text-[40px] font-semibold leading-tight tracking-[-0.02em]">{monthName}</h1>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={onPrev} className={navBtn} aria-label="Previous month">
            <BackIcon size={18} />
          </button>
          <button type="button" onClick={onNext} disabled={!canNext} className={navBtn} aria-label="Next month">
            <ForwardIcon size={18} />
          </button>
        </div>
      </header>

      <div className="grid grid-cols-[repeat(auto-fit,minmax(160px,1fr))] gap-3">
        <div className={tile}>
          <div className={big}>{weekly ? stats.done : `${stats.done}/${stats.counted}`}</div>
          <div className="text-[13px] text-muted">days done</div>
        </div>
        <div className={tile}>
          <div className={`${big} text-ember`}>{h.streak.current}</div>
          <div className="text-[13px] text-muted">current streak{weekly ? " (weeks)" : ""}</div>
        </div>
        <div className={tile}>
          <div className={big}>{weekly ? h.streak.best : stats.best}</div>
          <div className="text-[13px] text-muted">{weekly ? "best streak (weeks)" : "best streak this month"}</div>
        </div>
        {!weekly && (
          <div className={tile}>
            <div className={big}>{stats.counted ? `${Math.round((stats.done / stats.counted) * 100)}%` : "–"}</div>
            <div className="text-[13px] text-muted">of days done</div>
          </div>
        )}
      </div>

      <section className="flex flex-col gap-2.5 rounded-[20px] border border-line bg-white p-5">
        <div className="grid grid-cols-7 gap-2">
          {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((w) => (
            <div key={w} className="px-1.5 text-[13px] font-semibold text-faint" aria-hidden="true">
              {w}
            </div>
          ))}
          {Array.from({ length: lead }).map((_, i) => (
            <div key={`lead-${i}`} />
          ))}
          {progress.days.map((day) => {
            const clickable = onDayClick && day.status !== "future" && day.status !== "before_start";
            const date = parseDate(day.date).toLocaleDateString(undefined, { month: "long", day: "numeric" });
            const aria = `${date}${WORD[day.status] ? `: ${WORD[day.status]}` : ""}`;
            return clickable ? (
              <button
                key={day.date}
                type="button"
                onClick={() => onDayClick(day)}
                aria-label={`${aria}. Change this day`}
                className="rounded-xl text-left transition hover:-translate-y-px hover:shadow-[0_2px_6px_rgba(0,0,0,0.08)]"
              >
                <Tile day={day} />
              </button>
            ) : (
              <div key={day.date} aria-label={aria}>
                <Tile day={day} />
              </div>
            );
          })}
        </div>
      </section>
      {isOwner && <p className="-mt-4 text-[13px] text-muted">Click a day to mark it done, a rest day, or clear it.</p>}

      {h.target_minutes != null && (
        <section className="rounded-[20px] border border-line bg-white p-5">
          <h2 className="mb-3 font-display text-lg font-semibold">Minutes per week</h2>
          <WeeklyMinutes weeks={progress.weekly_minutes} target={h.target_minutes} />
        </section>
      )}

      {isOwner && (
        <div>
          <button type="button" onClick={onTogglePause} className={secondaryBtn}>
            {h.active ? "Pause this habit" : "Resume this habit"}
          </button>
        </div>
      )}

      {dialog}
    </DesktopShell>
  );
}

function Tile({ day }: { day: Day }) {
  const n = parseDate(day.date).getDate();
  const box = "box-border flex h-[76px] flex-col justify-between rounded-xl px-2.5 py-2";
  switch (day.status) {
    case "done":
      return (
        <div className={`${box} bg-ink text-white`}>
          <span className="text-sm font-semibold">{n}</span>
          <CheckIcon size={18} />
        </div>
      );
    case "missed":
      return (
        <div className={`${box} bg-[#F1EEE8] text-muted`}>
          <span className="text-sm">{n}</span>
          <span className="text-xs">Missed</span>
        </div>
      );
    case "pending":
      return (
        <div className={`${box} border-2 border-dashed border-ember px-[9px] py-[7px] text-ember`}>
          <span className="text-sm font-bold">{n}</span>
          <span className="text-xs font-semibold">Today</span>
        </div>
      );
    case "excused":
      return (
        <div className={`${box} bg-chip text-muted`}>
          <span className="text-sm">{n}</span>
          <span className="text-xs">Rest day</span>
        </div>
      );
    case "none":
      return (
        <div className={`${box} border border-line text-muted`}>
          <span className="text-sm">{n}</span>
        </div>
      );
    default: // future, before_start
      return (
        <div className={`${box} border border-[#EFEDE7] text-[#8A857B] ${day.status === "before_start" ? "opacity-60" : ""}`}>
          <span className="text-sm">{n}</span>
        </div>
      );
  }
}
