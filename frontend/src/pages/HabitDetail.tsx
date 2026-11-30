import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import type { CheckInStatus, Progress } from "../api";
import { api, parseDate, scheduleText } from "../api";
import { Calendar, monthStats } from "../components/Calendar";
import { BackIcon } from "../components/Icons";
import { ErrorBox, Page, Screen, Spinner, secondaryBtn } from "../components/Layout";
import { WeeklyMinutes } from "../components/WeeklyMinutes";
import { DesktopCalendar } from "../desktop/CalendarView";
import { useFamily } from "../useFamily";
import { useIsDesktop } from "../useIsDesktop";

function shiftMonth(month: string, n: number) {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(y, m - 1 + n, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

/** Design E: "One person's month calendar". The owner can also tap a day to fix it. */
export default function HabitDetail() {
  const { habitId } = useParams();
  const navigate = useNavigate();
  const { family, base, isOwner } = useFamily();
  const [month, setMonth] = useState<string | undefined>();
  const [progress, setProgress] = useState<Progress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<Progress["days"][number] | null>(null);
  const desktop = useIsDesktop();

  const load = useCallback(async () => {
    try {
      setError(null);
      setProgress(await api.progress(Number(habitId), month));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't load");
    }
  }, [habitId, month]);

  useEffect(() => {
    load();
  }, [load]);

  const back = base || "/";
  if (error) return <Page title="Calendar" back={back}><ErrorBox message={error} onRetry={load} /></Page>;
  if (!progress || !family) return <Spinner />;

  const h = progress.habit;
  const todayMonth = h.today.date.slice(0, 7);
  const stats = monthStats(progress.days);
  const weekly = h.frequency === "weekly";

  // One chip per active habit; a person's name alone unless they have more than one.
  const active = family.habits.filter((x) => x.active || x.id === h.id);
  const perPerson = new Map<number, number>();
  active.forEach((x) => perPerson.set(x.assigned_user_id, (perPerson.get(x.assigned_user_id) ?? 0) + 1));
  const chips = active.map((x) => {
    const who = x.assigned_user_id === family.you.user_id ? "You" : x.assigned_name;
    return { id: x.id, label: (perPerson.get(x.assigned_user_id) ?? 0) > 1 ? `${who} · ${x.title}` : who, streak: x.streak.current };
  });

  async function setDay(status: CheckInStatus | "clear") {
    if (!editing) return;
    if (status === "clear") {
      if (editing.checkin_id) await api.deleteCheckIn(editing.checkin_id);
    } else {
      await api.checkIn(h.id, { date: editing.date, status });
    }
    setEditing(null);
    load();
  }

  async function togglePause() {
    await api.updateHabit(h.id, { active: !h.active });
    load();
  }

  const pick = (id: number) => {
    setProgress(null);
    navigate(`${base}/habits/${id}`, { replace: true });
  };
  const prev = () => setMonth(shiftMonth(progress.month, -1));
  const next = () => setMonth(shiftMonth(progress.month, 1));
  const dialog = editing && (
    <DayEditor day={editing} centered={desktop} onPick={setDay} onClose={() => setEditing(null)} />
  );

  if (desktop)
    return (
      <DesktopCalendar
        family={family}
        base={base}
        isOwner={isOwner}
        progress={progress}
        chips={chips}
        onPick={pick}
        onPrev={prev}
        onNext={next}
        canNext={progress.month < todayMonth}
        onDayClick={isOwner ? setEditing : undefined}
        onTogglePause={togglePause}
        dialog={dialog}
      />
    );

  const tile = "flex flex-col gap-0.5 rounded-2xl border border-line bg-white p-3";

  return (
    <Screen>
      <header className="flex items-center gap-1 px-3 pb-1 pt-5">
        <Link to={back} aria-label="Back to your circle" className="flex h-11 w-11 items-center justify-center rounded-full active:bg-chip">
          <BackIcon />
        </Link>
        <span className="text-[15px] font-semibold">Calendar</span>
      </header>

      <main className="flex flex-col gap-4 px-4 pb-6 pt-1">
        {chips.length > 1 && (
          <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 pt-0.5" role="group" aria-label="Choose a person">
            {chips.map((c) => {
              const on = c.id === h.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => !on && pick(c.id)}
                  className={`min-h-11 shrink-0 whitespace-nowrap rounded-full border px-4 text-[15px] ${
                    on ? "border-ink bg-ink font-semibold text-white" : "border-field bg-white font-medium active:bg-chip"
                  }`}
                >
                  {c.label}
                </button>
              );
            })}
          </div>
        )}

        <p className="-mb-1 px-1 text-sm text-muted">
          {h.assigned_name} · {scheduleText(h)}
          {h.target_minutes ? ` · ${h.target_minutes} min` : ""}
          {!h.active && " · paused"}
        </p>

        <Calendar
          progress={progress}
          onPrev={prev}
          onNext={next}
          canNext={progress.month < todayMonth}
          onDayClick={isOwner ? setEditing : undefined}
        />
        {isOwner && <p className="-mt-2 px-1 text-[13px] text-muted">Tap a day to mark it done, a rest day, or clear it.</p>}

        <div className="grid grid-cols-3 gap-2">
          <div className={tile}>
            <span className="font-display text-[22px] font-semibold">{weekly ? stats.done : `${stats.done}/${stats.counted}`}</span>
            <span className="text-xs text-muted">days done</span>
          </div>
          <div className={tile}>
            <span className="font-display text-[22px] font-semibold text-ember">{h.streak.current}</span>
            <span className="text-xs text-muted">current streak{weekly ? " (wks)" : ""}</span>
          </div>
          <div className={tile}>
            <span className="font-display text-[22px] font-semibold">{weekly ? h.streak.best : stats.best}</span>
            <span className="text-xs text-muted">{weekly ? "best streak (wks)" : "best this month"}</span>
          </div>
        </div>

        {h.target_minutes != null && (
          <section className="rounded-[20px] border border-line bg-white p-4">
            <h2 className="mb-3 font-display text-lg font-semibold">Minutes per week</h2>
            <WeeklyMinutes weeks={progress.weekly_minutes} target={h.target_minutes} />
          </section>
        )}

        {isOwner && (
          <button type="button" onClick={togglePause} className={`${secondaryBtn} w-full`}>
            {h.active ? "Pause this habit" : "Resume this habit"}
          </button>
        )}
      </main>

      {dialog}
    </Screen>
  );
}

/** Owner fixes one day. A bottom sheet on phones, a centered dialog on desktop. */
function DayEditor({
  day,
  centered,
  onPick,
  onClose,
}: {
  day: Progress["days"][number];
  centered: boolean;
  onPick: (s: CheckInStatus | "clear") => void;
  onClose: () => void;
}) {
  return (
    <div
      className={`fixed inset-0 z-10 flex justify-center bg-black/40 ${centered ? "items-center p-6" : "items-end"}`}
      onClick={onClose}
      onKeyDown={(e) => e.key === "Escape" && onClose()}
    >
      <div
        className={
          centered
            ? "w-full max-w-md rounded-3xl bg-white p-6"
            : "w-full max-w-[430px] rounded-t-3xl bg-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]"
        }
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Change day"
      >
        <h2 className="mb-4 font-display text-xl font-semibold">
          {parseDate(day.date).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}
        </h2>
        <div className="grid gap-2">
          <button autoFocus onClick={() => onPick("done")} className="rounded-[14px] bg-ink p-4 text-lg font-semibold text-white">
            Done
          </button>
          <button onClick={() => onPick("excused")} className="rounded-[14px] border border-field bg-white p-4 text-lg font-semibold">
            Rest day <span className="text-base font-normal text-muted">(sick, travel, weather)</span>
          </button>
          {day.checkin_id && (
            <button onClick={() => onPick("clear")} className="rounded-[14px] bg-white p-4 text-lg font-semibold text-red-700 ring-1 ring-red-200">
              Clear this day
            </button>
          )}
          <button onClick={onClose} className="p-3 text-base text-muted">
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}
