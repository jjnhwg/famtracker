import { type FormEvent, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import type { HabitKey, MemberSummary, Published, UserHabit } from "../api";
import { api, habitInfo, isYesNo, habitPast, habitQuestion, habitsOf, lastSevenDays } from "../api";
import { HabitIcon, WeekDots } from "../components/Habit";
import { BackIcon, CheckIcon, FlameIcon } from "../components/Icons";
import { Avatar, ErrorBox, Spinner, inputCls, primaryBtn } from "../components/Layout";
import { SettingsButton, Shell } from "../components/Shell";
import { paths, useSession } from "../session";
import { useSummary } from "../useSummary";

/** Design 4 "Their daily check-in": one question, one big button, your streak, your family. */
export default function CheckIn() {
  const session = useSession();
  const { me } = session;
  const p = paths(session);
  const [params] = useSearchParams();
  const { summary, error, load, publish } = useSummary(me.familyId);
  const [picked, setPicked] = useState<HabitKey | null>(null);
  const [busy, setBusy] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<{ p: Published; text: string; synced: boolean } | null>(null);
  const [justDone, setJustDone] = useState<string | null>(null); // userId: show "Nice work" before the consumers catch up

  if (!summary) {
    return <Shell active="checkin">{error ? <div className="px-5 pt-10"><ErrorBox message={error} onRetry={load} /></div> : <Spinner />}</Shell>;
  }

  const forId = me.role === "owner" ? params.get("for") : null;
  const subject = summary.members.find((m) => m.userId === forId) ?? summary.members.find((m) => m.userId === me.userId)!;
  const mine = subject.userId === me.userId;
  const who = mine ? "you" : subject.name;
  const onBehalf = mine ? undefined : subject.userId;
  const habits = habitsOf(subject);
  const habit = habits.find((h) => h.key === picked) ?? habits[0];
  const status = justDone === subject.userId && subject.today === "pending" ? "done" : subject.today;
  const habitHref = forId ? `${p.habit}?for=${forId}` : p.habit;
  const weekday = new Date(`${summary.today}T12:00:00`).toLocaleDateString(undefined, { weekday: "long" });

  async function send(fn: () => Promise<Published>, text: string, marksDone: boolean) {
    setBusy(true);
    setSendError(null);
    try {
      const pending = publish(fn, subject.userId);
      if (marksDone) setJustDone(subject.userId);
      const r = await pending;
      setReceipt({ ...r, text });
    } catch (e) {
      setJustDone(null);
      setSendError(e instanceof Error ? e.message : "Couldn't save it. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  const logAmount = (h: UserHabit, n: number) =>
    send(() => api.checkIn(h.key, n, onBehalf, h.unit), habitPast(h.key, n, mine ? "You" : subject.name, h.unit), true);

  const others = summary.members.filter((m) => m.userId !== subject.userId);

  return (
    <Shell active={mine ? "checkin" : "circle"}>
      <div className="flex flex-col gap-[22px] px-5 pt-6 lg:grid lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start lg:gap-8 lg:p-0">
        <div className="flex flex-col gap-[22px]">
          <header className="relative text-center lg:text-left">
            {!mine && (
              <Link to={p.circle} aria-label="Back to everyone" className="absolute -left-3 -top-2 flex h-11 w-11 items-center justify-center rounded-full active:bg-chip lg:hidden">
                <BackIcon />
              </Link>
            )}
            {mine && (
              <div className="absolute -right-3 -top-2 lg:hidden">
                <SettingsButton />
              </div>
            )}
            <div className="text-base text-muted">
              {mine ? `Hi ${me.name} · ${weekday}` : `Logging for ${subject.name} · ${weekday}`}
            </div>
            {habit ? (
              <h1 className="mt-1.5 font-display text-[28px] font-semibold leading-[1.2] tracking-[-0.02em] lg:text-[36px]">{habitQuestion(habit, who)}</h1>
            ) : (
              <h1 className="mt-1.5 font-display text-[28px] font-semibold leading-[1.2] tracking-[-0.02em] lg:text-[36px]">
                {mine ? "Pick your habit to get started" : `${subject.name} hasn’t picked a habit yet`}
              </h1>
            )}
          </header>

          {habits.length > 1 && (
            <div className="flex justify-center gap-2 lg:justify-start" role="group" aria-label="Which habit">
              {habits.map((h) => {
                const on = h.key === habit?.key;
                return (
                  <button
                    key={h.key}
                    type="button"
                    aria-pressed={on}
                    onClick={() => setPicked(h.key)}
                    className={`flex min-h-11 items-center gap-1.5 rounded-full border px-4 text-[15px] ${on ? "border-done bg-done font-semibold text-on-done" : "border-field bg-surface font-medium"}`}
                  >
                    <HabitIcon habit={h.key} size={16} />
                    {habitInfo(h.key, h.unit).label}
                  </button>
                );
              })}
            </div>
          )}

          {habit ? (
            <section className="flex flex-col items-center gap-5 lg:rounded-[24px] lg:border lg:border-line lg:bg-surface lg:py-12">
              <BigButton status={status} busy={busy} onTap={() => logAmount(habit, habit.target)} />
              {sendError && <div className="w-full max-w-sm"><ErrorBox message={sendError} /></div>}
              <MoreOptions
                key={`${habit.key}-${subject.userId}`}
                habit={habit}
                busy={busy}
                canRest={status === "pending"}
                onLog={(n) => logAmount(habit, n)}
                onRest={() => send(() => api.skip(habit.key, onBehalf), `Rest day for ${mine ? "you" : subject.name}`, false)}
                habitHref={habitHref}
              />
              {receipt && <Receipt {...receipt} />}
            </section>
          ) : (
            <section className="flex flex-col items-center gap-4 rounded-[20px] border-2 border-dashed border-field px-6 py-10 text-center">
              <p className="max-w-xs text-[15px] text-muted">
                One small thing to do every day: a walk, some reading, water, or something of your own. Your family sees it next to your streak.
              </p>
              <Link to={habitHref} className={`${primaryBtn} w-auto px-6`}>
                {mine ? "Pick my habit" : `Pick ${subject.name}’s habit`}
              </Link>
            </section>
          )}
        </div>

        <aside className="flex flex-col gap-[22px] lg:gap-4">
          <StreakCard m={subject} today={summary.today} status={status} mine={mine} />
          {others.length > 0 && (
            <section className="flex flex-col gap-2.5 lg:rounded-[20px] lg:border lg:border-line lg:bg-surface lg:p-[18px]">
              <div className="flex items-baseline justify-between">
                <h2 className="text-sm font-semibold">Your family today</h2>
                <Link to={p.circle} className="-my-2 rounded-lg px-2 py-2 text-sm font-semibold underline">
                  See everyone
                </Link>
              </div>
              <ul className="grid grid-cols-4 gap-2">
                {others.map((m) => (
                  <FamilyFace key={m.userId} m={m} isMe={m.userId === me.userId} />
                ))}
              </ul>
            </section>
          )}
        </aside>
      </div>
    </Shell>
  );
}

function BigButton({ status, busy, onTap }: { status: MemberSummary["today"]; busy: boolean; onTap: () => void }) {
  const ring = "flex h-[220px] w-[220px] flex-col items-center justify-center gap-2 rounded-full";
  if (status === "done")
    return (
      <div className={`${ring} border-[3px] border-done bg-done text-on-done`} role="status">
        <CheckIcon size={48} />
        <span className="font-display text-[26px] font-semibold">Nice work!</span>
        <span className="text-sm opacity-80">{busy ? "Saving…" : "Done for today"}</span>
      </div>
    );
  if (status === "rest")
    return (
      <div className={`${ring} border-[3px] border-line bg-chip`} role="status">
        <span className="font-display text-[26px] font-semibold">Rest day</span>
        <span className="text-sm text-muted">Your streak is safe</span>
      </div>
    );
  return (
    <button
      type="button"
      onClick={onTap}
      disabled={busy}
      className={`${ring} border-[3px] border-dashed border-ember bg-surface text-ink active:scale-[0.98] disabled:opacity-60`}
    >
      <CheckIcon size={44} strokeWidth={2} className="text-ember" />
      <span className="font-display text-2xl font-semibold">{busy ? "Saving…" : "Yes, I did it"}</span>
      <span className="text-sm text-muted">Tap once</span>
    </button>
  );
}

/** Small links under the big button: a different amount, a rest day, change the habit. */
function MoreOptions({
  habit,
  busy,
  canRest,
  onLog,
  onRest,
  habitHref,
}: {
  habit: UserHabit;
  busy: boolean;
  canRest: boolean;
  onLog: (n: number) => void;
  onRest: () => void;
  habitHref: string;
}) {
  const [open, setOpen] = useState(false);
  const [custom, setCustom] = useState("");
  const info = habitInfo(habit.key, habit.unit, habit.target);
  const amounts = info.amounts;

  function submit(e: FormEvent) {
    e.preventDefault();
    const n = parseInt(custom, 10);
    if (n > 0 && n <= 1440) {
      onLog(n);
      setCustom("");
      setOpen(false);
    }
  }

  return (
    <div className="flex w-full max-w-sm flex-col items-center gap-3">
      <div className="flex flex-wrap justify-center gap-x-1 text-sm">
        {!isYesNo(habit) && (
          <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="rounded-lg px-2 py-2.5 text-muted underline active:bg-chip">
            Log a different amount
          </button>
        )}
        {canRest && (
          <button type="button" onClick={onRest} disabled={busy} className="rounded-lg px-2 py-2.5 text-muted underline active:bg-chip disabled:opacity-40">
            Take a rest day
          </button>
        )}
        <Link to={habitHref} className="rounded-lg px-2 py-2.5 text-muted underline active:bg-chip">
          Change habit
        </Link>
      </div>
      {open && (
        <div className="flex w-full flex-col gap-2 rounded-[18px] border border-line bg-surface p-3.5">
          <div className="grid grid-cols-4 gap-2">
            {amounts.map((n) => (
              <button
                key={n}
                type="button"
                disabled={busy}
                onClick={() => {
                  onLog(n);
                  setOpen(false);
                }}
                className="flex min-h-[52px] flex-col items-center justify-center rounded-[14px] border border-field font-display text-lg font-semibold active:bg-chip disabled:opacity-50"
              >
                {n}
                <span className="font-sans text-[11px] font-medium text-muted">{info.unit}</span>
              </button>
            ))}
          </div>
          <form onSubmit={submit} className="flex gap-2">
            <input
              className={`${inputCls} h-11 flex-1 text-[15px]`}
              inputMode="numeric"
              pattern="[0-9]*"
              placeholder={`Other (${info.unit})`}
              value={custom}
              onChange={(e) => setCustom(e.target.value.replace(/\D/g, ""))}
              aria-label={`Other amount in ${info.unit}`}
            />
            <button disabled={busy || !custom} className="h-11 rounded-[14px] bg-done px-4 text-[15px] font-semibold text-on-done disabled:opacity-40">
              Log
            </button>
          </form>
        </div>
      )}
    </div>
  );
}

function StreakCard({ m, today, status, mine }: { m: MemberSummary; today: string; status: MemberSummary["today"]; mine: boolean }) {
  // Before the Streak Service catches up, count today in already.
  const n = status === "done" && m.today === "pending" ? m.streak.current + 1 : m.streak.current;
  const days = lastSevenDays({ ...m, today: status }, today);
  const doneThisWeek = days.filter((d) => d.kind === "done" || d.kind === "rest").length;
  const message =
    status === "done"
      ? doneThisWeek === 7
        ? "All 7 days. Your family can see it."
        : "Checked in. Your family can see it."
      : status === "rest"
        ? "Rest day. The streak is safe."
        : n > 0
          ? "Check in today to keep it going."
          : "Check in today to start a streak.";
  return (
    <section className="flex flex-col gap-4 rounded-[20px] border border-line bg-surface p-[18px]">
      <div className="flex items-center justify-center gap-2">
        <FlameIcon size={30} className="text-ember" />
        <span className="font-display text-[40px] font-bold leading-none text-ember">{n}</span>
        <span className="text-base font-medium text-muted">{mine ? "day streak" : `day streak for ${m.name}`}</span>
      </div>
      <WeekDots days={days} big />
      <div className="text-center text-sm text-muted">
        {message}
        {m.streak.best > n && ` Best: ${m.streak.best}.`}
      </div>
    </section>
  );
}

function FamilyFace({ m, isMe }: { m: MemberSummary; isMe: boolean }) {
  const label = `${isMe ? "You" : m.name}: ${m.today === "done" ? "done today" : m.today === "rest" ? "rest day" : "not yet"}, ${m.streak.current} day streak`;
  return (
    <li className="flex flex-col items-center gap-1.5" aria-label={label}>
      <div className="relative" aria-hidden="true">
        <Avatar name={m.name} size="lg" />
        {m.today !== "pending" && (
          <div className="absolute -bottom-0.5 -right-0.5 flex h-[18px] w-[18px] items-center justify-center rounded-full border-2 border-paper bg-done text-[9px] text-on-done">
            {m.today === "done" ? <CheckIcon size={10} strokeWidth={4} /> : "z"}
          </div>
        )}
      </div>
      <span className="max-w-full truncate text-[13px]" aria-hidden="true">
        {isMe ? "You" : m.name}
      </span>
    </li>
  );
}

/** What the API answered: proof the event is in Kafka, and whether the consumers have caught up. */
function Receipt({ p, text, synced }: { p: Published; text: string; synced: boolean }) {
  return (
    <div className="flex flex-col items-center gap-0.5 text-center text-[12px] text-faint" aria-live="polite">
      <span className="font-semibold text-muted">{text}</span>
      <span className="font-mono">
        {p.type} → partition {p.partition} · offset {p.offset}
      </span>
      <span>{synced ? "Streak updated." : "In Kafka. Services still catching up…"}</span>
    </div>
  );
}
