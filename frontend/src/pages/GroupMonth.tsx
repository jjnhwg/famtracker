import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import type { DayStatus, Family, Progress } from "../api";
import { api, parseDate } from "../api";
import { monthStats } from "../components/Calendar";
import { BackIcon } from "../components/Icons";
import { Avatar, ErrorBox, Page, Screen, Spinner } from "../components/Layout";
import { useFamily } from "../useFamily";

export const BAR: Record<DayStatus, string> = {
  done: "bg-ink",
  missed: "bg-[#E3DFD6]",
  excused: "bg-chip",
  pending: "border-[1.5px] border-dashed border-ember",
  future: "border border-line",
  before_start: "border border-line opacity-50",
  none: "border border-line",
};

/** This month's progress for every active habit, in the family's habit order. */
export function useMonthRows(family: Family | null) {
  const [rows, setRows] = useState<Progress[] | null>(null);
  const [loadErr, setLoadErr] = useState<string | null>(null);

  const ids = family?.habits.filter((h) => h.active).map((h) => h.id).join(",");
  useEffect(() => {
    if (ids === undefined) return;
    let gone = false;
    setLoadErr(null);
    Promise.all(ids ? ids.split(",").map((id) => api.progress(Number(id))) : [])
      .then((r) => !gone && setRows(r))
      .catch((e) => !gone && setLoadErr(e instanceof Error ? e.message : "Couldn't load"));
    return () => {
      gone = true;
    };
  }, [ids]);

  return { rows, loadErr };
}

/** Design D: "Everyone's month at a glance". One strip per active habit; tap a row for its calendar. */
export default function GroupMonth() {
  const { family, error, reload, base } = useFamily();
  const { rows, loadErr } = useMonthRows(family);

  const back = base || "/";
  if (error || loadErr)
    return (
      <Page title="This month" back={back}>
        <ErrorBox message={(error || loadErr)!} onRetry={reload} />
      </Page>
    );
  if (!family || !rows) return <Spinner />;

  const monthIso = rows[0]?.month ?? family.habits[0]?.today.date.slice(0, 7);
  const monthName = monthIso ? parseDate(`${monthIso}-01`).toLocaleDateString(undefined, { month: "long" }) : "This month";
  const shortMonth = monthIso ? parseDate(`${monthIso}-01`).toLocaleDateString(undefined, { month: "short" }) : "";

  let allDone = 0;
  let allCounted = 0;
  const items = rows.map((p) => {
    const s = monthStats(p.days);
    allDone += s.done;
    allCounted += s.counted;
    const h = p.habit;
    const name = h.assigned_user_id === family.you.user_id ? "You" : h.assigned_name;
    return { p, s, name, avatar: name === "You" ? family.you.name : name, weekly: h.frequency === "weekly" };
  });
  const pct = allCounted ? Math.round((allDone / allCounted) * 100) : null;

  return (
    <Screen>
      <header className="flex flex-col gap-3 px-5 pb-2 pt-5">
        <div className="-ml-3 flex items-center gap-1">
          <Link to={back} aria-label="Back to today" className="flex h-11 w-11 items-center justify-center rounded-full active:bg-chip">
            <BackIcon />
          </Link>
          <div className="text-[13px] font-semibold uppercase tracking-[0.08em] text-muted">{family.name}</div>
        </div>
        <div className="flex items-end justify-between">
          <h1 className="font-display text-[30px] font-semibold tracking-[-0.02em]">{monthName}</h1>
          {pct != null && (
            <div className="text-right">
              <div className="font-display text-[22px] font-semibold">{pct}%</div>
              <div className="text-[13px] text-muted">of check-ins done</div>
            </div>
          )}
        </div>
      </header>

      <main className="flex flex-col gap-2.5 px-4 pb-4 pt-2">
        {items.length === 0 && (
          <p className="rounded-[18px] border border-line bg-white p-5 text-[15px] text-muted">No habits yet. Once someone has one, their month shows up here.</p>
        )}
        {items.map(({ p, s, name, avatar, weekly }) => (
          <Link
            key={p.habit.id}
            to={`${base}/habits/${p.habit.id}`}
            className="flex flex-col gap-2.5 rounded-[18px] border border-line bg-white px-3.5 pb-3 pt-3.5 active:bg-paper"
          >
            <div className="flex items-center gap-2.5">
              <Avatar name={avatar} size="sm" />
              <div className="min-w-0 flex-grow">
                <div className="text-[15px] font-semibold">{name}</div>
                <div className="truncate text-xs text-muted">{p.habit.title}</div>
              </div>
              <div className="shrink-0 text-right">
                <div className="font-display text-[17px] font-semibold">{weekly ? s.done : `${s.done}/${s.counted}`}</div>
                <div className="text-[11px] text-faint">days</div>
              </div>
            </div>
            <div
              className="flex gap-0.5"
              role="img"
              aria-label={`${name}: ${s.done} of ${s.counted} days done in ${monthName}`}
            >
              {p.days.map((d) => (
                <div key={d.date} className={`h-[22px] flex-1 rounded-[3px] box-border ${BAR[d.status]}`} />
              ))}
            </div>
            <div className="flex justify-between text-[11px] text-faint">
              <span>{shortMonth} 1</span>
              <span>
                {shortMonth} {p.days.length}
              </span>
            </div>
          </Link>
        ))}

        {items.length > 0 && (
          <div className="flex flex-wrap justify-center gap-x-4 gap-y-1 pt-1 text-xs text-muted">
            <Key cls="bg-ink" label="Done" />
            <Key cls="bg-[#E3DFD6]" label="Missed" />
            <Key cls="border-[1.5px] border-dashed border-ember" label="Not yet today" />
          </div>
        )}
      </main>
    </Screen>
  );
}

function Key({ cls, label }: { cls: string; label: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className={`inline-block h-3 w-3 rounded-[3px] ${cls}`} aria-hidden="true" />
      {label}
    </span>
  );
}
