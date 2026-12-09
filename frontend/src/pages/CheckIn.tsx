import { type FormEvent, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import type { DayKind, DayLog, DayStatus, HabitKey, MemberSummary, Published, UserHabit } from "../api";
import { MAX_HABITS, amountText, api, forHabit, habitInfo, habitLabel, isYesNo, habitPast, habitQuestion, habitsOf, lastSevenDays, restReason } from "../api";
import { HabitIcon, WeekDots } from "../components/Habit";
import { BackIcon, CheckIcon, FlameIcon, PlusIcon } from "../components/Icons";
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
  const [busy, setBusy] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<{ p: Published; text: string; synced: boolean } | null>(null);
  // "userId:habit" just checked in or undone: show it before the consumers catch up.
  const [optimistic, setOptimistic] = useState<{ key: string; today: DayStatus } | null>(null);

  if (!summary) {
    return <Shell active="checkin">{error ? <div className="px-5 pt-10"><ErrorBox message={error} onRetry={load} /></div> : <Spinner />}</Shell>;
  }

  const forId = me.role === "owner" ? params.get("for") : null;
  const subject = summary.members.find((m) => m.userId === forId) ?? summary.members.find((m) => m.userId === me.userId)!;
  const mine = subject.userId === me.userId;
  const who = mine ? "you" : subject.name;
  const onBehalf = mine ? undefined : subject.userId;
  const habits = habitsOf(subject);
  const habit = habits[0]; // one habit: the big-button screen. Two or more: MultiHabits, a card each.
  const doneKey = (key: HabitKey) => `${subject.userId}:${key}`;
  const statusOf = (key: HabitKey) => {
    const t = forHabit(subject, key).today;
    if (optimistic?.key !== doneKey(key)) return t;
    if (optimistic.today === "done") return t === "pending" ? "done" : t;
    return "pending"; // undone

  };
  const view = habit ? forHabit(subject, habit.key) : subject;
  const status = habit ? statusOf(habit.key) : subject.today;
  const habitHref = forId ? `${p.habit}?for=${forId}` : p.habit;
  const weekday = new Date(`${summary.today}T12:00:00`).toLocaleDateString(undefined, { weekday: "long" });

  async function send(fn: () => Promise<Published>, text: string, shows: { key: HabitKey; today: DayStatus } | null) {
    setBusy(true);
    setSendError(null);
    try {
      const pending = publish(fn, subject.userId);
      setOptimistic(shows && { key: doneKey(shows.key), today: shows.today });
      const r = await pending;
      setReceipt({ ...r, text });
    } catch (e) {
      setOptimistic(null);
      setSendError(e instanceof Error ? e.message : "Couldn't save it. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  const logAmount = (h: UserHabit, n: number) =>
    send(() => api.checkIn(h.key, n, onBehalf, h.unit), habitPast(h.key, n, mine ? "You" : subject.name, h.unit), { key: h.key, today: "done" });

  const undo = (h: UserHabit) =>
    send(
      () => api.undo(h.key, onBehalf),
      `Took back today's ${habitInfo(h.key, h.unit).label.toLowerCase()} for ${mine ? "you" : subject.name}`,
      { key: h.key, today: "pending" },
    );

  /** Change an earlier day: done (with its whole amount), a rest day, or not done. */
  const editDay = (h: UserHabit, date: string, to: DayEdit, was: DayKind) => {
    const day = new Date(`${date}T12:00:00`).toLocaleDateString(undefined, { weekday: "long" });
    const whose = mine ? "" : ` for ${subject.name}`;
    if (to.kind === "done")
      return send(
        () => api.checkIn(h.key, to.amount, onBehalf, h.unit, { date, replace: true }),
        `${day}: ${habitPast(h.key, to.amount, mine ? "You" : subject.name, h.unit)}`,
        null,
      );
    if (to.kind === "missed") return send(() => api.undo(h.key, onBehalf, date), `Cleared ${day}${whose}`, null);
    return send(
      async () => {
        if (was === "done") await api.undo(h.key, onBehalf, date); // a done day stays done otherwise
        return api.skip(h.key, onBehalf, date);
      },
      `${day} is now a rest day${whose}`,
      null,
    );
  };

  const others = summary.members.filter((m) => m.userId !== subject.userId);
  const multi = habits.length > 1;
  const addHref = `${p.habit}?add=1${forId ? `&for=${forId}` : ""}`;
  const canAdd = habits.length > 0 && habits.length < MAX_HABITS;

  return (
    <Shell active={mine ? "checkin" : "circle"}>
      <div className="flex flex-col gap-[22px] px-5 pt-6 lg:grid lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start lg:gap-8 lg:p-0">
        {multi ? (
          <MultiHabits
            habits={habits}
            subject={subject}
            today={summary.today}
            greeting={mine ? `Hi ${me.name} · ${weekday}` : `Logging for ${subject.name} · ${weekday}`}
            mine={mine}
            backHref={mine ? undefined : p.circle}
            statusOf={statusOf}
            busy={busy}
            sendError={sendError}
            receipt={receipt}
            onLog={logAmount}
            onUndo={undo}
            onRest={(h, reason) => send(() => api.skip(h.key, onBehalf, undefined, reason), `Rest day for ${mine ? "you" : subject.name}`, null)}
            onEditDay={editDay}
            habitHref={habitHref}
            addHref={canAdd ? addHref : undefined}
            homeHref={p.circle}
          />
        ) : (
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

          {habit ? (
            <section className="flex flex-col items-center gap-5 lg:rounded-[24px] lg:border lg:border-line lg:bg-surface lg:py-12">
              <BigButton status={status} busy={busy} onTap={() => logAmount(habit, habit.target)} />
              {status === "rest" && <RestNote reason={restReason(subject, habit.key, summary.today)} />}
              {sendError && <div className="w-full max-w-sm"><ErrorBox message={sendError} /></div>}
              <MoreOptions
                key={`${habit.key}-${subject.userId}`}
                habit={habit}
                busy={busy}
                status={status}
                onLog={(n) => logAmount(habit, n)}
                onUndo={() => undo(habit)}
                onRest={(reason) => send(() => api.skip(habit.key, onBehalf, undefined, reason), `Rest day for ${mine ? "you" : subject.name}`, null)}
                habitHref={habitHref}
                past={{ m: view, today: summary.today, onEdit: (date, to, was) => editDay(habit, date, to, was) }}
              />
              {receipt && <Receipt {...receipt} />}
              {status === "done" && <HomeLink href={p.circle} />}
              {canAdd && <AddHabitLink href={addHref} />}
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
        )}

        <aside className="flex flex-col gap-[22px] lg:gap-4">
          {!multi && <StreakCard m={view} today={summary.today} status={status} mine={mine} />}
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
  status,
  onLog,
  onUndo,
  onRest,
  habitHref,
  past,
}: {
  habit: UserHabit;
  busy: boolean;
  status: DayStatus;
  onLog: (n: number) => void;
  onUndo: () => void;
  onRest: (reason?: string) => void;
  habitHref: string;
  past: PastProps;
}) {
  const [open, setOpen] = useState(false);
  const [resting, setResting] = useState(false);
  const [editing, setEditing] = useState(false);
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
        {status !== "pending" && (
          <button type="button" onClick={onUndo} disabled={busy} className="rounded-lg px-2 py-2.5 font-semibold text-ink underline active:bg-chip disabled:opacity-40">
            {status === "rest" ? "Undo rest day" : "Undo, I didn’t do it"}
          </button>
        )}
        {status === "pending" && (
          <button type="button" onClick={() => setResting((o) => !o)} aria-expanded={resting} disabled={busy} className="rounded-lg px-2 py-2.5 text-muted underline active:bg-chip disabled:opacity-40">
            Take a rest day
          </button>
        )}
        <button type="button" onClick={() => setEditing((o) => !o)} aria-expanded={editing} className="rounded-lg px-2 py-2.5 text-muted underline active:bg-chip">
          Edit past days
        </button>
        <Link to={habitHref} className="rounded-lg px-2 py-2.5 text-muted underline active:bg-chip">
          Change habit
        </Link>
      </div>
      {resting && status === "pending" && (
        <RestForm
          busy={busy}
          onCancel={() => setResting(false)}
          onSubmit={(reason) => {
            onRest(reason);
            setResting(false);
          }}
        />
      )}
      {editing && <PastDays habit={habit} busy={busy} {...past} />}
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

function StreakCard({
  m,
  today,
  status,
  mine,
  habitName,
}: {
  m: MemberSummary;
  today: string;
  status: MemberSummary["today"];
  mine: boolean;
  habitName?: string; // set when there's more than one habit: whose streak this is
}) {
  // Before the Streak Service catches up, count today in (or out) already.
  const n =
    status === "done" && m.today === "pending"
      ? m.streak.current + 1
      : status === "pending" && m.today === "done"
        ? Math.max(0, m.streak.current - 1)
        : m.streak.current;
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
        <span className="text-base font-medium text-muted">
          {habitName ? `day ${habitName.toLowerCase()} streak` : "day streak"}
          {!mine && ` for ${m.name}`}
        </span>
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
        <Avatar name={m.name} face={m.face} size="lg" />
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

/** Board I: two or more habits, one card each, every card with its own streak, week and button. */
function MultiHabits({
  habits,
  subject,
  today,
  greeting,
  mine,
  backHref,
  statusOf,
  busy,
  sendError,
  receipt,
  onLog,
  onUndo,
  onRest,
  onEditDay,
  habitHref,
  addHref,
  homeHref,
}: {
  habits: UserHabit[];
  subject: MemberSummary;
  today: string;
  greeting: string;
  mine: boolean;
  backHref?: string;
  statusOf: (key: HabitKey) => DayStatus;
  busy: boolean;
  sendError: string | null;
  receipt: { p: Published; text: string; synced: boolean } | null;
  onLog: (h: UserHabit, n: number) => void;
  onUndo: (h: UserHabit) => void;
  onRest: (h: UserHabit, reason?: string) => void;
  onEditDay: (h: UserHabit, date: string, to: DayEdit, was: DayKind) => void;
  habitHref: string;
  addHref?: string;
  homeHref: string;
}) {
  const n = habits.filter((h) => statusOf(h.key) !== "pending").length;
  const allDone = n === habits.length;
  return (
    <div className="flex flex-col gap-[18px]">
      <header className="relative flex flex-col gap-3">
        {backHref && (
          <Link to={backHref} aria-label="Back to everyone" className="absolute -left-3 -top-2 flex h-11 w-11 items-center justify-center rounded-full active:bg-chip lg:hidden">
            <BackIcon />
          </Link>
        )}
        {mine && (
          <div className="absolute -right-3 -top-2 lg:hidden">
            <SettingsButton />
          </div>
        )}
        <div className={`text-base text-muted ${backHref ? "pl-8 lg:pl-0" : ""}`}>{greeting}</div>
        <h1 className="font-display text-[30px] font-semibold leading-[1.15] tracking-[-0.02em] lg:text-[36px]">
          {allDone ? "All done for today." : `${n} of ${habits.length} done today`}
        </h1>
        <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${habits.length}, minmax(0, 1fr))` }} role="img" aria-label={`${n} of ${habits.length} habits done`}>
          {habits.map((h, i) => (
            <div key={h.key} className={`h-2.5 rounded-full ${i < n ? "bg-done" : "bg-line"}`} />
          ))}
        </div>
      </header>

      {allDone && (
        <div role="status" className="flex items-center gap-3 rounded-[18px] bg-done px-4 py-3.5 text-on-done">
          <CheckIcon size={26} />
          <div>
            <div className="text-base font-bold">{habits.length === 2 ? "Both" : "All"} done today!</div>
            <div className="text-sm opacity-90">{mine ? "Your family can see it." : `${subject.name}’s family can see it.`}</div>
          </div>
        </div>
      )}

      {sendError && <ErrorBox message={sendError} />}

      {habits.map((h) => (
        <HabitCard
          key={h.key}
          habit={h}
          m={forHabit(subject, h.key)}
          status={statusOf(h.key)}
          today={today}
          busy={busy}
          onLog={(amt) => onLog(h, amt)}
          onUndo={() => onUndo(h)}
          onRest={(reason) => onRest(h, reason)}
          onEditDay={(date, to, was) => onEditDay(h, date, to, was)}
          habitHref={habitHref}
        />
      ))}

      {receipt && <Receipt {...receipt} />}
      {allDone && <HomeLink href={homeHref} />}
      {addHref && <AddHabitLink href={addHref} />}
    </div>
  );
}

function HabitCard({
  habit,
  m,
  status,
  today,
  busy,
  onLog,
  onUndo,
  onRest,
  onEditDay,
  habitHref,
}: {
  habit: UserHabit;
  m: MemberSummary & { log?: DayLog }; // already seen through this habit (forHabit)
  status: DayStatus;
  today: string;
  busy: boolean;
  onLog: (n: number) => void;
  onUndo: () => void;
  onRest: (reason?: string) => void;
  onEditDay: PastProps["onEdit"];
  habitHref: string;
}) {
  // Before the Streak Service catches up, count today in (or back out) already.
  const n = Math.max(0, m.streak.current + (status === "done" && m.today === "pending" ? 1 : status === "pending" && m.today === "done" ? -1 : 0));
  const days = lastSevenDays({ ...m, streak: { ...m.streak, current: n }, today: status }, today);
  const label = habitLabel(habit);
  return (
    <section className="flex flex-col gap-3.5 rounded-[22px] border border-line bg-surface p-[18px]">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-chip">
            <HabitIcon habit={habit.key} size={18} />
          </span>
          <div className="min-w-0">
            <h2 className="font-display text-[21px] font-semibold leading-tight">{label}</h2>
            <div className="text-sm text-muted">Every day</div>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1" aria-label={`${n} day streak`}>
          <FlameIcon size={20} className={n > 0 ? "text-ember" : "text-faint"} />
          <span aria-hidden="true" className={`font-display text-2xl font-bold ${n > 0 ? "text-ember" : "text-faint"}`}>{n}</span>
          <span aria-hidden="true" className="text-[13px] text-muted">{n === 1 ? "day" : "days"}</span>
        </div>
      </div>

      <WeekDots days={days} big />

      {status === "done" ? (
        <button
          type="button"
          onClick={onUndo}
          disabled={busy}
          aria-label={`${label}: done today. Tap to undo.`}
          className="flex h-14 items-center justify-center gap-2 rounded-2xl bg-done text-[17px] font-bold text-on-done disabled:opacity-60"
        >
          <CheckIcon size={20} />
          {busy ? "Saving…" : "Done today"}
        </button>
      ) : status === "rest" ? (
        <div className="flex flex-col gap-2">
          <div role="status" className="flex h-14 items-center justify-center rounded-2xl bg-chip text-[17px] font-bold text-muted">
            Rest day · streak is safe
          </div>
          <RestNote reason={m.log?.notes?.[today]} />
        </div>
      ) : (
        <button
          type="button"
          onClick={() => onLog(habit.target)}
          disabled={busy}
          aria-label={`${label}: yes, I did it`}
          className="h-14 rounded-2xl border-2 border-dashed border-ember bg-surface text-[17px] font-bold text-ink active:scale-[0.99] disabled:opacity-60"
        >
          {busy ? "Saving…" : "Yes, I did it"}
        </button>
      )}

      <MoreOptions
        habit={habit}
        busy={busy}
        status={status}
        onLog={onLog}
        onUndo={onUndo}
        onRest={onRest}
        habitHref={habitHref}
        past={{ m, today, onEdit: onEditDay }}
      />
    </section>
  );
}

/** "Why the rest day?" Optional: the family sees it next to the rest day. */
function RestForm({ busy, onSubmit, onCancel }: { busy: boolean; onSubmit: (reason: string) => void; onCancel: () => void }) {
  const [reason, setReason] = useState("");
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit(reason);
      }}
      className="flex w-full flex-col gap-2.5 rounded-[18px] border border-line bg-surface p-3.5 text-left"
    >
      <label htmlFor="rest-reason" className="text-[15px] font-semibold">
        Why are you taking a rest day?
      </label>
      <textarea
        id="rest-reason"
        className={`${inputCls.replace("h-[52px]", "h-[84px]")} resize-none py-2.5 text-[15px]`}
        maxLength={200}
        placeholder="Sore knees, busy day, feeling sick…"
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        autoFocus
      />
      <div className="text-[13px] text-muted">Optional. Your family will see this.</div>
      <div className="flex gap-2">
        <button type="button" onClick={onCancel} className="h-11 flex-1 rounded-[14px] border border-field text-[15px] font-semibold active:bg-chip">
          Cancel
        </button>
        <button disabled={busy} className="h-11 flex-1 rounded-[14px] bg-done text-[15px] font-semibold text-on-done disabled:opacity-40">
          {busy ? "Saving…" : "Take rest day"}
        </button>
      </div>
    </form>
  );
}

/** The reason given for today's rest day, if any. */
function RestNote({ reason }: { reason?: string }) {
  if (!reason) return null;
  return <p className="text-center text-sm italic text-muted">“{reason}”</p>;
}

/** After checking in: back to the family's home screen. */
function HomeLink({ href }: { href: string }) {
  return (
    <Link to={href} className={`${primaryBtn} w-full`}>
      Back to home
    </Link>
  );
}

function AddHabitLink({ href }: { href: string }) {
  return (
    <Link
      to={href}
      className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl border-[1.5px] border-dashed border-field text-[15px] font-bold active:bg-chip"
    >
      <PlusIcon size={18} />
      Add another habit
    </Link>
  );
}

/** A short confirmation after logging. */
function Receipt({ text }: { p: Published; text: string; synced: boolean }) {
  return (
    <div className="flex flex-col items-center text-center text-[12px]" aria-live="polite">
      <span className="font-semibold text-muted">{text}</span>
    </div>
  );
}

// ---- editing earlier days

/** What an earlier day becomes: done (its whole amount), a rest day, or not done. */
type DayEdit = { kind: "done"; amount: number } | { kind: "rest" } | { kind: "missed" };

interface PastProps {
  m: MemberSummary & { log?: DayLog }; // seen through this habit (forHabit)
  today: string;
  onEdit: (date: string, to: DayEdit, was: DayKind) => void;
}

/** The 6 days before today, newest first; tap one to change it. */
function PastDays({ habit, busy, m, today, onEdit }: PastProps & { habit: UserHabit; busy: boolean }) {
  const [openDate, setOpenDate] = useState<string | null>(null);
  const days = lastSevenDays(m, today).filter((d) => d.date !== today).reverse();
  return (
    <ul className="flex w-full flex-col gap-1.5 rounded-[18px] border border-line bg-surface p-2" aria-label="Past days">
      {days.map((d) => (
        <PastDay
          key={d.date}
          habit={habit}
          date={d.date}
          kind={d.kind}
          amount={m.log?.amounts?.[d.date]}
          busy={busy}
          open={openDate === d.date}
          onToggle={() => setOpenDate((o) => (o === d.date ? null : d.date))}
          onEdit={(to) => {
            onEdit(d.date, to, d.kind);
            setOpenDate(null);
          }}
        />
      ))}
    </ul>
  );
}

function PastDay({
  habit,
  date,
  kind,
  amount,
  busy,
  open,
  onToggle,
  onEdit,
}: {
  habit: UserHabit;
  date: string;
  kind: DayKind;
  amount?: number;
  busy: boolean;
  open: boolean;
  onToggle: () => void;
  onEdit: (to: DayEdit) => void;
}) {
  const [custom, setCustom] = useState("");
  const info = habitInfo(habit.key, habit.unit, habit.target);
  const yesNo = isYesNo(habit);
  const name = new Date(`${date}T12:00:00`).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
  const status =
    kind === "done"
      ? amount && !yesNo
        ? `Done · ${amountText(habit.key, amount, habit.unit)}`
        : "Done"
      : kind === "rest"
        ? "Rest day"
        : "Not done";
  const choice = "min-h-[44px] rounded-[14px] border border-field px-3 text-[15px] font-semibold active:bg-chip disabled:opacity-50";

  function submit(e: FormEvent) {
    e.preventDefault();
    const n = parseInt(custom, 10);
    if (n > 0 && n <= 1440) {
      onEdit({ kind: "done", amount: n });
      setCustom("");
    }
  }

  return (
    <li className="flex flex-col">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="flex min-h-[48px] items-center justify-between gap-3 rounded-[12px] px-3 text-left active:bg-chip"
      >
        <span className="text-[15px] font-semibold">{name}</span>
        <span className="flex items-center gap-2 text-sm text-muted">
          {kind === "done" && <CheckIcon size={14} strokeWidth={3} className="text-done" />}
          {status}
        </span>
      </button>
      {open && (
        <div className="flex flex-col gap-2 px-2 pb-2 pt-1">
          {yesNo ? (
            kind !== "done" && (
              <button type="button" disabled={busy} onClick={() => onEdit({ kind: "done", amount: 1 })} className={`${choice} bg-done text-on-done`}>
                I did it
              </button>
            )
          ) : (
            <>
              <div className="grid grid-cols-4 gap-2">
                {info.amounts.map((n) => (
                  <button
                    key={n}
                    type="button"
                    disabled={busy}
                    aria-pressed={kind === "done" && amount === n}
                    onClick={() => onEdit({ kind: "done", amount: n })}
                    className={`flex min-h-[48px] flex-col items-center justify-center rounded-[14px] border font-display text-lg font-semibold active:bg-chip disabled:opacity-50 ${
                      kind === "done" && amount === n ? "border-done bg-done text-on-done" : "border-field"
                    }`}
                  >
                    {n}
                    <span className="font-sans text-[11px] font-medium opacity-70">{info.unit}</span>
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
                  aria-label={`Other amount in ${info.unit} for ${name}`}
                />
                <button disabled={busy || !custom} className="h-11 rounded-[14px] bg-done px-4 text-[15px] font-semibold text-on-done disabled:opacity-40">
                  Save
                </button>
              </form>
            </>
          )}
          <div className="flex gap-2">
            {kind !== "rest" && (
              <button type="button" disabled={busy} onClick={() => onEdit({ kind: "rest" })} className={`${choice} flex-1`}>
                Rest day
              </button>
            )}
            {kind !== "missed" && (
              <button type="button" disabled={busy} onClick={() => onEdit({ kind: "missed" })} className={`${choice} flex-1`}>
                Didn’t do it
              </button>
            )}
          </div>
        </div>
      )}
    </li>
  );
}
