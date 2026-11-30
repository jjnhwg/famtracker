import { type FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import type { HabitKey, Me, MemberSummary, Published, Summary } from "../api";
import { HABITS, api, habitInfo } from "../api";
import { AppearancePicker } from "../components/AppearancePicker";
import { CheckIcon, FlameIcon } from "../components/Icons";
import { Avatar, ErrorBox, Screen, Spinner, inputCls } from "../components/Layout";

/** The home screen for everyone: check in, see your streak, the family, and this week's leaderboard. */
export default function Today({ me, base }: { me: Me; base: string }) {
  const navigate = useNavigate();
  const [summary, setSummary] = useState<Summary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [habit, setHabit] = useState<HabitKey>("walk");
  const [forUser, setForUser] = useState(me.userId); // organizer may log for someone else
  const [receipt, setReceipt] = useState<{ p: Published; text: string; synced: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const timers = useRef<number[]>([]);

  const load = useCallback(async () => {
    try {
      const s = await api.summary(me.familyId);
      setSummary(s);
      setError(null);
      return s;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't load.");
      return null;
    }
  }, [me.familyId]);

  useEffect(() => {
    load();
    const onFocus = () => document.visibilityState === "visible" && load();
    document.addEventListener("visibilitychange", onFocus);
    return () => {
      document.removeEventListener("visibilitychange", onFocus);
      timers.current.forEach(clearTimeout);
    };
  }, [load]);

  /**
   * Publish, then wait for the consumers. The API answered 202 as soon as Kafka
   * had the event; the Streak and Leaderboard services save it a moment later.
   * Re-read a few times until the numbers move (eventual consistency).
   */
  async function send(fn: () => Promise<Published>, text: string) {
    setBusy(true);
    setError(null);
    try {
      const before = JSON.stringify(summary?.members.find((m) => m.userId === forUser));
      const p = await fn();
      navigator.vibrate?.(60);
      setReceipt({ p, text, synced: false });
      timers.current.forEach(clearTimeout);
      timers.current = [400, 1200, 2500, 5000].map((ms) =>
        window.setTimeout(async () => {
          const s = await load();
          const after = JSON.stringify(s?.members.find((m) => m.userId === forUser));
          if (s && after !== before) {
            setReceipt((r) => (r && r.p.eventId === p.eventId ? { ...r, synced: true } : r));
            timers.current.forEach(clearTimeout);
          }
        }, ms),
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't save it. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    await api.logout();
    navigate("/login", { replace: true });
  }

  if (!summary) return error ? <Screen className="px-5 pt-10"><ErrorBox message={error} onRetry={load} /></Screen> : <Spinner />;

  const isOwner = me.role === "owner";
  const subject = summary.members.find((m) => m.userId === forUser) ?? summary.members.find((m) => m.userId === me.userId)!;
  const mine = subject.userId === me.userId;
  const h = habitInfo(habit);
  const dateText = new Date(`${summary.today}T12:00:00`).toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" });
  const onBehalf = mine ? undefined : subject.userId;

  return (
    <Screen className="gap-5 px-5 pt-8">
      <header className="flex flex-col gap-1">
        <div className="flex items-center justify-between">
          <div className="text-[13px] font-semibold uppercase tracking-[0.08em] text-muted">{me.familyName}</div>
          {isOwner && (
            <Link to="/people" className="-my-2 rounded-lg px-2 py-2 text-sm font-semibold underline">
              People &amp; links
            </Link>
          )}
        </div>
        <h1 className="font-display text-[30px] font-semibold leading-tight tracking-[-0.02em]">Hi {me.name}</h1>
        <div className="text-[15px] text-muted">{dateText}</div>
      </header>

      <StreakCard m={subject} mine={mine} />

      {isOwner && summary.members.length > 1 && (
        <label className="flex items-center gap-2 text-sm">
          <span className="font-semibold">Logging for</span>
          <select
            className="h-10 flex-1 rounded-[10px] border border-field bg-surface px-3 text-[15px]"
            value={forUser}
            onChange={(e) => {
              setForUser(e.target.value);
              setReceipt(null);
            }}
          >
            {summary.members.map((m) => (
              <option key={m.userId} value={m.userId}>
                {m.userId === me.userId ? `${m.name} (you)` : m.name}
              </option>
            ))}
          </select>
        </label>
      )}

      <div className="flex gap-1 rounded-xl bg-well p-1" role="tablist" aria-label="Habit">
        {HABITS.map((x) => (
          <button
            key={x.key}
            role="tab"
            aria-selected={habit === x.key}
            onClick={() => setHabit(x.key)}
            className={`h-10 flex-1 rounded-[10px] text-[15px] font-semibold ${habit === x.key ? "bg-surface shadow-sm" : "text-muted"}`}
          >
            {x.label}
          </button>
        ))}
      </div>

      <CheckInPanel
        key={`${habit}-${subject.userId}`}
        habit={habit}
        m={subject}
        mine={mine}
        busy={busy}
        onCheckIn={(n) => send(() => api.checkIn(habit, n, onBehalf), `${mine ? "You" : subject.name} ${h.verb} ${n} ${h.unit}`)}
        onRest={() => send(() => api.skip(habit, onBehalf), `Rest day for ${mine ? "you" : subject.name}`)}
        onGoal={(n) => send(() => api.setGoal(habit, n, onBehalf), `New goal: ${n} ${h.unit} a day`)}
      />

      {error && <ErrorBox message={error} />}
      {receipt && <Receipt {...receipt} />}

      <FamilyToday summary={summary} meId={me.userId} />
      <Leaderboard summary={summary} habit={habit} meId={me.userId} />

      <AppearancePicker />

      <footer className="mt-auto flex justify-center pt-2">
        <div className="flex justify-center gap-1 text-sm text-muted">
        <button onClick={load} className="rounded-lg px-3 py-2.5 active:bg-chip">
          Refresh
        </button>
        {isOwner && !base && (
          <button onClick={signOut} className="rounded-lg px-3 py-2.5 active:bg-chip">
            Sign out
          </button>
        )}
        </div>
      </footer>
    </Screen>
  );
}

function StreakCard({ m, mine }: { m: MemberSummary; mine: boolean }) {
  const n = m.streak.current;
  const status =
    m.today === "done" ? "Checked in today." : m.today === "rest" ? "Rest day today. Streak is safe." : n > 0 ? "Check in today to keep it going." : "Check in to start a streak.";
  return (
    <section className="flex items-center gap-4 rounded-[20px] border border-line bg-surface p-[18px]">
      <div className="flex items-center gap-1.5">
        <FlameIcon size={30} className="text-ember" />
        <span className="font-display text-[40px] font-bold leading-none text-ember">{n}</span>
      </div>
      <div className="min-w-0">
        <div className="text-base font-semibold">
          {mine ? "Your" : `${m.name}’s`} streak · {n === 1 ? "1 day" : `${n} days`}
        </div>
        <div className="text-sm text-muted">
          {status}
          {m.streak.best > n && ` Best: ${m.streak.best}.`}
        </div>
      </div>
    </section>
  );
}

function CheckInPanel({
  habit,
  m,
  mine,
  busy,
  onCheckIn,
  onRest,
  onGoal,
}: {
  habit: HabitKey;
  m: MemberSummary;
  mine: boolean;
  busy: boolean;
  onCheckIn: (n: number) => void;
  onRest: () => void;
  onGoal: (n: number) => void;
}) {
  const h = habitInfo(habit);
  const [custom, setCustom] = useState("");
  const [editingGoal, setEditingGoal] = useState(false);
  const goal = m.goals[habit];
  const week = m.week[habit] ?? 0;
  const weeklyGoal = goal ? goal * 7 : null;
  const pct = weeklyGoal ? Math.min(100, Math.round((100 * week) / weeklyGoal)) : 0;

  function submitCustom(e: FormEvent) {
    e.preventDefault();
    const n = parseInt(custom, 10);
    if (n > 0 && n <= 1440) {
      onCheckIn(n);
      setCustom("");
    }
  }

  return (
    <section className="flex flex-col gap-4 rounded-[20px] border border-line bg-surface p-[18px]">
      <h2 className="font-display text-[22px] font-semibold leading-tight">
        How many {h.unit} {mine ? "did you" : `did ${m.name}`} {habit === "walk" ? "walk" : habit === "reading" ? "read" : "drink"}?
      </h2>

      <div className="grid grid-cols-4 gap-2">
        {h.amounts.map((n) => (
          <button
            key={n}
            onClick={() => onCheckIn(n)}
            disabled={busy}
            className="flex min-h-[56px] flex-col items-center justify-center rounded-[14px] border-2 border-dashed border-ember bg-surface font-display text-xl font-semibold active:scale-[0.97] active:bg-paper disabled:opacity-50"
          >
            {n}
            <span className="font-sans text-[11px] font-medium text-muted">{h.unit}</span>
          </button>
        ))}
      </div>

      <form onSubmit={submitCustom} className="flex gap-2">
        <input
          className={`${inputCls} h-11 flex-1 text-[15px]`}
          inputMode="numeric"
          pattern="[0-9]*"
          placeholder={`Other amount (${h.unit})`}
          value={custom}
          onChange={(e) => setCustom(e.target.value.replace(/\D/g, ""))}
          aria-label={`Other amount in ${h.unit}`}
        />
        <button disabled={busy || !custom} className="h-11 rounded-[14px] bg-done px-4 text-[15px] font-semibold text-on-done disabled:opacity-40">
          Log
        </button>
      </form>

      <div className="flex flex-col gap-1.5">
        <div className="flex justify-between text-sm">
          <span className="font-semibold">This week</span>
          <span className="text-muted">
            {week} {weeklyGoal ? `of ${weeklyGoal}` : ""} {h.unit}
          </span>
        </div>
        {weeklyGoal && (
          <div className="h-2 overflow-hidden rounded bg-line" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Weekly goal">
            <div className="h-2 rounded bg-done transition-[width]" style={{ width: `${pct}%` }} />
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3 text-sm">
        {editingGoal ? (
          <GoalForm
            unit={h.unit}
            initial={goal}
            disabled={busy}
            onSave={(n) => {
              onGoal(n);
              setEditingGoal(false);
            }}
            onCancel={() => setEditingGoal(false)}
          />
        ) : (
          <>
            <button onClick={() => setEditingGoal(true)} className="-mx-2 rounded-lg px-2 py-2 text-muted underline active:bg-chip">
              {goal ? `Daily goal: ${goal} ${h.unit}` : "Set a daily goal"}
            </button>
            <button
              onClick={onRest}
              disabled={busy || m.today !== "pending"}
              className="-mx-2 rounded-lg px-2 py-2 font-semibold underline active:bg-chip disabled:no-underline disabled:opacity-40"
            >
              Take a rest day
            </button>
          </>
        )}
      </div>
    </section>
  );
}

function GoalForm({ unit, initial, disabled, onSave, onCancel }: { unit: string; initial?: number; disabled: boolean; onSave: (n: number) => void; onCancel: () => void }) {
  const [v, setV] = useState(initial ? String(initial) : "");
  return (
    <form
      className="flex w-full items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        const n = parseInt(v, 10);
        if (n > 0 && n <= 1440) onSave(n);
      }}
    >
      <input
        autoFocus
        className={`${inputCls} h-10 w-24 text-[15px]`}
        inputMode="numeric"
        value={v}
        onChange={(e) => setV(e.target.value.replace(/\D/g, ""))}
        aria-label={`Daily goal in ${unit}`}
      />
      <span className="flex-1 text-muted">{unit} a day</span>
      <button type="button" onClick={onCancel} className="rounded-lg px-2 py-2 text-muted">
        Cancel
      </button>
      <button disabled={disabled || !v} className="h-10 rounded-[10px] bg-done px-3 font-semibold text-on-done disabled:opacity-40">
        Save
      </button>
    </form>
  );
}

/** What the API answered: proof the event is in Kafka, and whether the consumers have caught up. */
function Receipt({ p, text, synced }: { p: Published; text: string; synced: boolean }) {
  return (
    <section className="flex flex-col gap-1 rounded-[14px] bg-chip px-4 py-3 text-sm" aria-live="polite">
      <div className="flex items-center gap-1.5 font-semibold">
        <CheckIcon size={16} />
        {text}
      </div>
      <div className="font-mono text-[12px] text-muted">
        {p.type} → habit-events · partition {p.partition} · offset {p.offset}
      </div>
      <div className="text-[12px] text-muted">{synced ? "Streak and leaderboard updated." : "Saved to Kafka. Waiting for the services to catch up…"}</div>
    </section>
  );
}

function FamilyToday({ summary, meId }: { summary: Summary; meId: string }) {
  if (summary.members.length < 2) return null;
  return (
    <section className="flex flex-col gap-2.5">
      <h2 className="text-sm font-semibold">Your family today</h2>
      <ul className="grid grid-cols-4 gap-2">
        {summary.members.map((m) => (
          <li key={m.userId} className="flex flex-col items-center gap-1" aria-label={`${m.name}: ${m.today === "done" ? "done today" : m.today === "rest" ? "rest day" : "not yet"}, ${m.streak.current} day streak`}>
            <div className="relative">
              <Avatar name={m.name} size="lg" dark={m.today === "done"} />
              {m.today !== "pending" && (
                <div className="absolute -bottom-0.5 -right-0.5 flex h-[18px] w-[18px] items-center justify-center rounded-full border-2 border-paper bg-done text-[9px] text-on-done">
                  {m.today === "done" ? <CheckIcon size={10} strokeWidth={4} /> : "z"}
                </div>
              )}
            </div>
            <span className="max-w-full truncate text-[13px]" aria-hidden="true">
              {m.userId === meId ? "You" : m.name}
            </span>
            <span className="flex items-center text-[12px] font-semibold text-ember" aria-hidden="true">
              <FlameIcon size={12} />
              {m.streak.current}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Leaderboard({ summary, habit, meId }: { summary: Summary; habit: HabitKey; meId: string }) {
  const h = habitInfo(habit);
  const rows = summary.members
    .map((m) => ({ m, total: m.week[habit] ?? 0 }))
    .sort((a, b) => b.total - a.total || a.m.name.localeCompare(b.m.name));
  const top = rows[0]?.total || 1;
  const weekOf = new Date(`${summary.weekOf}T12:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric" });

  return (
    <section className="flex flex-col gap-3 rounded-[20px] border border-line bg-surface p-[18px]">
      <div className="flex items-baseline justify-between">
        <h2 className="font-display text-lg font-semibold">This week · {h.label}</h2>
        <span className="text-[12px] text-muted">since Mon {weekOf}</span>
      </div>
      <ol className="flex flex-col gap-2.5">
        {rows.map(({ m, total }, i) => (
          <li key={m.userId} className="flex items-center gap-3">
            <span className="w-4 text-right font-display text-sm font-semibold text-muted">{i + 1}</span>
            <Avatar name={m.name} size="sm" />
            <div className="min-w-0 flex-1">
              <div className="flex justify-between text-sm">
                <span className="truncate font-semibold">{m.userId === meId ? "You" : m.name}</span>
                <span className="text-muted">
                  {total} {h.unit}
                </span>
              </div>
              <div className="mt-1 h-1.5 overflow-hidden rounded bg-line">
                <div className="h-1.5 rounded bg-done" style={{ width: `${Math.round((100 * total) / top)}%` }} />
              </div>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
