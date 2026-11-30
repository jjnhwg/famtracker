import { Link } from "react-router-dom";
import type { Family, Habit } from "../api";
import { parseDate } from "../api";
import { monthStats } from "../components/Calendar";
import { DayDots } from "../components/DayDots";
import { FlameIcon } from "../components/Icons";
import { Avatar } from "../components/Layout";
import { TodayAction, habitLine, nameFor } from "../components/TodayAction";
import { BAR, useMonthRows } from "../pages/GroupMonth";
import { DesktopShell, DesktopTitle, calendarHref } from "./Shell";

/** Desktop artboard "Today + month": everyone's card for today, then the whole month as strips. */
export function DesktopDashboard({ family, onChange }: { family: Family; onChange: (h: Habit) => void }) {
  const active = family.habits.filter((h) => h.active);
  const paused = family.habits.filter((h) => !h.active);
  const counted = active.filter((h) => h.today.status !== "before_start");
  const done = counted.filter((h) => h.today.status === "done").length;
  const pct = counted.length ? Math.round((done / counted.length) * 100) : 0;
  const todayIso = active[0]?.today.date;
  const today = todayIso ? parseDate(todayIso) : new Date();

  return (
    <DesktopShell family={family} base="" section="today">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <DesktopTitle>Today</DesktopTitle>
          <div className="mt-0.5 text-base text-muted">
            {today.toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" })}
          </div>
        </div>
        {counted.length > 0 && (
          <div className="flex w-[320px] max-w-full flex-col gap-2">
            <div className="flex justify-between text-sm">
              <span className="font-semibold">
                {done} of {counted.length} done today
              </span>
              <span className="text-muted">{pct}%</span>
            </div>
            <div
              className="h-2 overflow-hidden rounded bg-line"
              role="progressbar"
              aria-label="Done today"
              aria-valuenow={done}
              aria-valuemin={0}
              aria-valuemax={counted.length}
            >
              <div className="h-2 bg-ink transition-[width]" style={{ width: `${pct}%` }} />
            </div>
          </div>
        )}
      </header>

      {active.length === 0 ? (
        <section className="flex flex-col gap-2 rounded-[18px] border border-line bg-white p-6">
          <h2 className="font-display text-xl font-semibold">No habits yet</h2>
          <p className="text-[15px] text-muted">Pick a habit for someone and they'll see it on their link.</p>
          <div className="mt-1 flex gap-4 text-[15px] font-semibold">
            <Link to="/invite" className="underline">Invite someone</Link>
            <Link to="/habits/new" className="underline">Create a habit</Link>
          </div>
        </section>
      ) : (
        <section aria-label="Everyone today" className="grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-3.5">
          {active.map((h) => (
            <PersonCard key={h.id} h={h} family={family} onChange={onChange} />
          ))}
        </section>
      )}

      {active.length > 0 && <MonthStrips family={family} />}

      {paused.length > 0 && (
        <section>
          <h2 className="mb-2 text-[13px] font-semibold uppercase tracking-[0.08em] text-muted">Paused</h2>
          <ul className="flex flex-wrap gap-2">
            {paused.map((h) => (
              <li key={h.id}>
                <Link to={`/habits/${h.id}`} className="block rounded-[14px] border border-line bg-white px-4 py-2.5 text-[15px] hover:bg-chip">
                  <span className="font-semibold">{nameFor(h, family)}</span> <span className="text-muted">· {h.title}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </DesktopShell>
  );
}

function PersonCard({ h, family, onChange }: { h: Habit; family: Family; onChange: (h: Habit) => void }) {
  const name = nameFor(h, family);
  const mine = h.assigned_user_id === family.you.user_id;
  const member = family.members.find((m) => m.id === h.assigned_user_id);
  const unit = h.streak.unit === "weeks" ? (h.streak.current === 1 ? "week" : "weeks") : h.streak.current === 1 ? "day" : "days";

  return (
    <article className="flex flex-col gap-3.5 rounded-[18px] border border-line bg-white p-[18px]">
      <Link to={`/habits/${h.id}`} className="-m-1 flex items-center gap-3 rounded-xl p-1 hover:bg-paper">
        <Avatar name={name === "You" ? family.you.name : name} />
        <div className="min-w-0 flex-grow">
          <div className="text-base font-semibold">{name}</div>
          <div className="truncate text-sm text-muted">{habitLine(h)}</div>
        </div>
        <div className="flex shrink-0 items-center gap-1" aria-label={`${h.streak.current} ${unit} in a row`}>
          <FlameIcon className="text-ember" />
          <span className="font-display text-[22px] font-bold text-ember">{h.streak.current}</span>
        </div>
      </Link>
      <div className="flex items-center justify-between gap-2">
        <DayDots days={h.recent} label="Last 7 days" />
        <TodayAction h={h} mine={mine} member={member} onChange={onChange} />
      </div>
    </article>
  );
}

function MonthStrips({ family }: { family: Family }) {
  const { rows, loadErr } = useMonthRows(family);
  const monthIso = rows?.[0]?.month ?? family.habits[0]?.today.date.slice(0, 7);
  const monthName = monthIso ? parseDate(`${monthIso}-01`).toLocaleDateString(undefined, { month: "long" }) : "This month";

  // Several habits for one person? Then the row needs the habit too.
  const perPerson = new Map<number, number>();
  (rows ?? []).forEach((p) => perPerson.set(p.habit.assigned_user_id, (perPerson.get(p.habit.assigned_user_id) ?? 0) + 1));

  return (
    <section className="flex flex-col gap-4 rounded-[20px] border border-line bg-white px-6 py-[22px]">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-display text-[22px] font-semibold">{monthName}</h2>
        <Link to={calendarHref(family, "")} className="text-sm font-semibold underline-offset-2 hover:underline">
          Open calendar
        </Link>
      </div>

      {loadErr ? (
        <p className="text-[15px] text-muted" role="alert">{loadErr}</p>
      ) : !rows ? (
        <div className="h-24 animate-pulse rounded-xl bg-paper" aria-label="Loading the month" />
      ) : (
        <div className="overflow-x-auto">
          <div className="flex min-w-[720px] flex-col gap-2">
            <div className="flex items-center gap-3" aria-hidden="true">
              <div className="w-[120px] shrink-0" />
              <div className="flex flex-grow gap-[3px]">
                {rows[0]?.days.map((d) => (
                  <div key={d.date} className="flex-1 text-center text-[10px] text-faint">
                    {parseDate(d.date).getDate()}
                  </div>
                ))}
              </div>
              <div className="w-14 shrink-0" />
            </div>

            {rows.map((p) => {
              const h = family.habits.find((x) => x.id === p.habit.id) ?? p.habit;
              // The month was fetched once; today's cell follows the live habit so "Mark done" shows up here too.
              const days = p.days.map((d) => (d.date === h.today.date ? { ...d, status: h.today.status } : d));
              const s = monthStats(days);
              const name = nameFor(h, family);
              const weekly = h.frequency === "weekly";
              const label = (perPerson.get(h.assigned_user_id) ?? 0) > 1 ? `${name} · ${h.title}` : name;
              return (
                <Link key={h.id} to={`/habits/${h.id}`} className="-mx-2 flex items-center gap-3 rounded-lg px-2 py-0.5 hover:bg-paper">
                  <div className="w-[120px] shrink-0 truncate text-sm font-semibold" title={label}>
                    {label}
                  </div>
                  <div className="flex flex-grow gap-[3px]" role="img" aria-label={`${label}: ${s.done} of ${s.counted} days done in ${monthName}`}>
                    {days.map((d) => (
                      <div key={d.date} className={`box-border h-6 flex-1 rounded ${BAR[d.status]}`} />
                    ))}
                  </div>
                  <div className="w-14 shrink-0 text-right font-display text-[15px] font-semibold">
                    {weekly ? s.done : `${s.done}/${s.counted}`}
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      )}

      <div className="flex flex-wrap gap-4 text-xs text-muted">
        <Key cls="bg-ink" label="Done" />
        <Key cls="bg-[#E3DFD6]" label="Missed" />
        <Key cls="border-[1.5px] border-dashed border-ember" label="Not yet today" />
      </div>
    </section>
  );
}

function Key({ cls, label }: { cls: string; label: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className={`box-border inline-block h-3 w-3 rounded-[3px] ${cls}`} aria-hidden="true" />
      {label}
    </span>
  );
}
