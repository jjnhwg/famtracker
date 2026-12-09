import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import type { DayKind, DayLog, History, MemberSummary, UserHabit } from "../api";
import { addDays, amountText, api, forHabit, habitLabel, habitsCovered, habitsOf, isYesNo, lastSevenDays } from "../api";
import { HabitIcon } from "../components/Habit";
import { BackIcon, CheckIcon, FlameIcon } from "../components/Icons";
import { Avatar, ErrorBox, Spinner, primaryBtn } from "../components/Layout";
import { Shell } from "../components/Shell";
import { paths, useSession } from "../session";
import { useSummary } from "../useSummary";

/**
 * "/family/:userId": one person, up close. Each habit's streak, this week
 * against their goal, the last 4 weeks as a calendar, and why they rested.
 */
export default function Person() {
  const session = useSession();
  const { me } = session;
  const p = paths(session);
  const { userId = "" } = useParams();
  const { summary, error, load } = useSummary(me.familyId);
  const [history, setHistory] = useState<History | null>(null);

  // Re-read with the summary (it refreshes every 30s), so the calendar keeps up.
  useEffect(() => {
    if (!summary) return;
    let cancelled = false;
    api.history(me.familyId, userId).then(
      (h) => !cancelled && setHistory(h),
      () => {
        /* the calendar falls back to the summary's last 7 days */
      },
    );
    return () => {
      cancelled = true;
    };
  }, [summary, me.familyId, userId]);

  if (!summary) {
    return <Shell active="circle">{error ? <div className="px-5 pt-10"><ErrorBox message={error} onRetry={load} /></div> : <Spinner />}</Shell>;
  }

  const m = summary.members.find((x) => x.userId === userId);
  if (!m) {
    return (
      <Shell active="circle">
        <div className="flex flex-col items-center gap-4 px-6 pt-16 text-center">
          <p className="font-display text-2xl font-semibold">That person isn’t in your group.</p>
          <Link to={p.circle} className={`${primaryBtn} w-auto px-6`}>Back to everyone</Link>
        </div>
      </Shell>
    );
  }

  const isMe = m.userId === me.userId;
  const habits = habitsOf(m);
  const { covered, total } = habitsCovered(m);
  const owner = me.role === "owner";
  const logHref = isMe ? p.checkin : owner ? `${p.checkin}?for=${m.userId}` : undefined;
  const weekPcts = habits.map((h) => weekProgress(m, h).pct);
  const weekPct = weekPcts.length ? Math.round(weekPcts.reduce((a, b) => a + b, 0) / weekPcts.length) : 0;
  const best = habits.reduce((b, h) => Math.max(b, forHabit(m, h.key).streak.current), 0);

  return (
    <Shell active={isMe ? "checkin" : "circle"}>
      <header className="flex flex-col gap-4 px-5 pb-2 pt-6 lg:p-0 lg:pb-7">
        <Link to={p.circle} className="-ml-3 flex h-11 w-fit items-center gap-1 rounded-full pr-3 text-[15px] font-medium text-muted active:bg-chip">
          <BackIcon />
          Everyone
        </Link>
        <div className="flex items-center gap-4">
          <Avatar name={m.name} face={m.face} size="xl" dark={isMe} />
          <div className="min-w-0">
            <h1 className="truncate font-display text-[30px] font-semibold leading-tight tracking-[-0.02em] lg:text-[36px]">{isMe ? "You" : m.name}</h1>
            <div className="text-[15px] text-muted">{m.role === "owner" ? "Organizer" : "Member"}</div>
          </div>
        </div>
        {total > 0 && (
          <dl className="grid grid-cols-3 gap-2 lg:max-w-[520px]">
            <Stat label="Done today" value={`${covered}/${total}`} />
            <Stat label="Top streak" value={`${best} ${best === 1 ? "day" : "days"}`} ember={best > 0} />
            <Stat label="Week’s goals" value={`${weekPct}%`} />
          </dl>
        )}
      </header>

      <section aria-label="Habits" className="grid flex-grow content-start gap-3 px-4 pb-4 pt-2 lg:grid-cols-[repeat(auto-fill,minmax(340px,1fr))] lg:gap-4 lg:p-0">
        {habits.length === 0 && (
          <div className="rounded-[18px] border-2 border-dashed border-field px-5 py-8 text-center text-[15px] text-muted">
            {isMe ? "You haven’t picked a habit yet." : `${m.name} hasn’t picked a habit yet.`}
          </div>
        )}
        {habits.map((h) => (
          <HabitCard key={h.key} m={m} h={h} today={summary.today} log={history?.habits[h.key]} from={history?.from} />
        ))}
      </section>

      {logHref && (
        <footer className="px-4 pb-2 pt-2 lg:mt-6 lg:max-w-[320px] lg:p-0">
          <Link to={logHref} className={primaryBtn}>
            <CheckIcon size={18} />
            {isMe ? "Open my check-in" : `Log for ${m.name}`}
          </Link>
        </footer>
      )}
    </Shell>
  );
}

function Stat({ label, value, ember = false }: { label: string; value: string; ember?: boolean }) {
  return (
    <div className="flex flex-col gap-0.5 rounded-[14px] border border-line bg-surface px-3 py-2.5">
      <dt className="text-[12px] font-medium text-muted">{label}</dt>
      <dd className={`font-display text-[20px] font-bold ${ember ? "text-ember" : ""}`}>{value}</dd>
    </div>
  );
}

/** This week (since Monday) against a week of their daily target. Yes/no habits count days. */
function weekProgress(m: MemberSummary, h: UserHabit) {
  const yesNo = isYesNo(h); // each yes/no check-in logs 1, so the week's total is its days
  const done = m.week[h.key] ?? 0;
  const goal = yesNo ? 7 : h.target * 7;
  return { done, goal, yesNo, pct: goal ? Math.min(100, Math.round((100 * done) / goal)) : 0 };
}

function HabitCard({ m, h, today, log, from }: { m: MemberSummary; h: UserHabit; today: string; log?: DayLog; from?: string }) {
  const v = forHabit(m, h.key);
  const { current, best } = v.streak;
  const days = calendar(m, h, today, log, from);
  const past = days.filter((d) => d.date <= today);
  const doneDays = past.filter((d) => d.kind === "done").length;
  const restDays = past.filter((d) => d.kind === "rest").length;
  const week = weekProgress(m, h);
  const weekText = week.yesNo ? `${week.done} of 7 days` : `${amountText(h.key, week.done, h.unit)} of ${amountText(h.key, week.goal, h.unit)}`;
  const notes = Object.entries({ ...v.log?.notes, ...log?.notes })
    .sort(([a], [b]) => b.localeCompare(a))
    .slice(0, 3);

  return (
    <article className="flex flex-col gap-4 rounded-[18px] border border-line bg-surface px-4 py-4 lg:p-5">
      <div className="flex items-center gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-paper">
          <HabitIcon habit={h.key} />
        </span>
        <div className="min-w-0 flex-grow">
          <h2 className="truncate text-base font-semibold">{habitLabel(h)}</h2>
          <div className="text-[13px] text-muted">{v.today === "done" ? "Done today" : v.today === "rest" ? "Rest day today" : "Not yet today"}</div>
        </div>
        <div className="flex shrink-0 flex-col items-end">
          <div className="flex items-center gap-1" aria-label={`${current} day streak`}>
            <FlameIcon size={18} className={current > 0 ? "text-ember" : "text-faint"} />
            <span aria-hidden="true" className={`font-display text-[22px] font-bold ${current > 0 ? "text-ember" : "text-faint"}`}>{current}</span>
          </div>
          <div className="text-[12px] text-muted">best {best}</div>
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <div className="flex justify-between text-[13px]">
          <span className="font-semibold">This week</span>
          <span className="text-muted">{weekText}</span>
        </div>
        <div className="h-2 overflow-hidden rounded bg-line" role="progressbar" aria-label={`${habitLabel(h)} this week`} aria-valuenow={week.pct} aria-valuemin={0} aria-valuemax={100}>
          <div className="h-2 rounded bg-done transition-[width]" style={{ width: `${week.pct}%` }} />
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <div className="flex justify-between text-[13px]">
          <span className="font-semibold">Last {Math.ceil(days.length / 7)} weeks</span>
          <span className="text-muted">
            {doneDays} done{restDays ? ` · ${restDays} rest` : ""}
          </span>
        </div>
        <Calendar days={days} h={h} today={today} />
      </div>

      {notes.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <div className="text-[13px] font-semibold">Rest days</div>
          <ul className="flex flex-col gap-1">
            {notes.map(([date, note]) => (
              <li key={date} className="break-words text-[13px] text-muted">
                <span className="font-medium text-ink">{new Date(`${date}T12:00:00`).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })}</span>{" "}
                <span className="italic">“{note}”</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </article>
  );
}

type CalDay = { date: string; kind: DayKind | "future"; amount?: number };

/**
 * Whole weeks, Monday first, from the history's start through this Sunday.
 * Without history (older API, or still loading) it's this week and last, from the summary.
 */
function calendar(m: MemberSummary, h: UserHabit, today: string, log?: DayLog, from?: string): CalDay[] {
  const v = forHabit(m, h.key);
  const recent = Object.fromEntries(lastSevenDays(v, today).map((d) => [d.date, d.kind]));
  const amounts = { ...v.log?.amounts, ...log?.amounts };
  const dow = (new Date(`${today}T12:00:00`).getDay() + 6) % 7; // Monday = 0
  const start = from ?? addDays(today, -dow - 7);
  const end = addDays(today, 6 - dow);
  const out: CalDay[] = [];
  for (let d = start; d <= end; d = addDays(d, 1)) {
    let kind: CalDay["kind"];
    if (d > today) kind = "future";
    else if (d === today) kind = v.today; // the summary is the freshest word on today
    else kind = log?.days?.[d] ?? (recent[d] as DayKind | undefined) ?? "missed";
    out.push({ date: d, kind, amount: amounts[d] });
  }
  return out;
}

const KIND_TEXT = { done: "done", rest: "rest day", missed: "missed", pending: "not yet", future: "" };

function Calendar({ days, h, today }: { days: CalDay[]; h: UserHabit; today: string }) {
  const heads = days.slice(0, 7).map((d) => new Date(`${d.date}T12:00:00`).toLocaleDateString(undefined, { weekday: "narrow" }));
  const showAmount = !isYesNo(h);
  return (
    <div className="grid grid-cols-7 gap-1.5" role="list" aria-label="Day by day">
      {heads.map((l, i) => (
        <div key={i} aria-hidden="true" className="text-center text-[11px] font-medium text-faint">
          {l}
        </div>
      ))}
      {days.map((d) => {
        const date = new Date(`${d.date}T12:00:00`);
        const label =
          d.kind === "future"
            ? ""
            : `${date.toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" })}: ${KIND_TEXT[d.kind]}${
                d.kind === "done" && showAmount && d.amount ? `, ${amountText(h.key, d.amount, h.unit)}` : ""
              }`;
        const cls =
          d.kind === "done"
            ? "bg-done text-on-done"
            : d.kind === "rest"
              ? "bg-chip text-muted"
              : d.kind === "pending"
                ? "border-2 border-dashed border-ember text-ember"
                : d.kind === "missed"
                  ? "border-[1.5px] border-ring text-faint"
                  : "text-faint opacity-50";
        return (
          <div
            key={d.date}
            role={d.kind === "future" ? "presentation" : "listitem"}
            aria-label={label || undefined}
            title={label || undefined}
            className={`flex aspect-square items-center justify-center rounded-[10px] text-[12px] font-semibold ${cls} ${d.date === today ? "ring-2 ring-ink ring-offset-1 ring-offset-surface" : ""}`}
          >
            <span aria-hidden="true">{d.kind === "rest" ? "z" : date.getDate()}</span>
          </div>
        );
      })}
    </div>
  );
}
