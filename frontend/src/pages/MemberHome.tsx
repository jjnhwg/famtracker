import { useState } from "react";
import { Link } from "react-router-dom";
import type { Family, Habit } from "../api";
import { addDays, checkInQuestion, parseDate, scheduleText } from "../api";
import { DayDots } from "../components/DayDots";
import { CheckIcon, FlameIcon } from "../components/Icons";
import { Avatar, Screen, Spinner, initial } from "../components/Layout";
import { DesktopCheckIn } from "../desktop/CheckInView";
import { useFamily } from "../useFamily";
import { useHabitCheckIn } from "../useHabitCheckIn";
import { useIsDesktop } from "../useIsDesktop";

/** What opens from the private link: the invite once, then the daily check-in. */
export default function MemberHome() {
  const { family, setFamily, error, reload, base } = useFamily();
  const [joined, setJoined] = useState(() => readJoined(family));
  const desktop = useIsDesktop();

  if (error) {
    return (
      <Screen className="items-center justify-center px-6 text-center">
        <p className="font-display text-2xl font-semibold">{error}</p>
        <p className="mt-2 text-[15px] text-muted">Ask whoever sent you this link for a new one.</p>
      </Screen>
    );
  }
  if (!family) return <Spinner />;

  if (!joined && !readJoined(family)) {
    return (
      <Join
        family={family}
        onJoin={() => {
          writeJoined(family);
          setJoined(true);
        }}
      />
    );
  }

  const updateHabit = (h: Habit) => setFamily({ ...family, habits: family.habits.map((x) => (x.id === h.id ? h : x)) });
  if (desktop) return <DesktopCheckIn family={family} base={base} onChange={updateHabit} onRefresh={reload} />;
  return <CheckIn family={family} base={base} onChange={updateHabit} onRefresh={reload} />;
}

// "I'm in" is remembered per person on this device. Storage can be unavailable
// (private mode, blocked site data): then the invite just shows again next time.
const joinKey = (f: Family) => `famtracker:joined:${f.you.user_id}`;
function readJoined(f: Family | null): boolean {
  if (!f) return false;
  try {
    return localStorage.getItem(joinKey(f)) === "1";
  } catch {
    return false;
  }
}
function writeJoined(f: Family) {
  try {
    localStorage.setItem(joinKey(f), "1");
  } catch {
    /* fine: see above */
  }
}

export function ownerName(f: Family) {
  return f.members.find((m) => m.role === "owner")?.name ?? "Your family";
}

/** Everyone else with a habit; done = all of their habits done today. */
export function familyToday(family: Family) {
  return family.members
    .filter((m) => m.id !== family.you.user_id)
    .map((m) => {
      const hs = family.habits.filter((h) => h.assigned_user_id === m.id && h.active);
      return { id: m.id, name: m.name, has: hs.length > 0, done: hs.length > 0 && hs.every((h) => h.today.status === "done") };
    })
    .filter((p) => p.has);
}

function listNames(names: string[]) {
  if (names.length <= 1) return names.join("");
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

// ----------------------------------------------------- 3 · They open the link

function Join({ family, onJoin }: { family: Family; onJoin: () => void }) {
  const inviter = ownerName(family);
  const mine = family.habits.filter((h) => h.assigned_user_id === family.you.user_id && h.active);
  const others = family.members.filter((m) => m.id !== family.you.user_id);
  const shown = others.slice(0, 5);

  return (
    <Screen className="gap-7 px-6 pt-14">
      <div className="flex flex-col items-center gap-4 text-center">
        <Avatar name={inviter} size="xl" dark />
        <div>
          <div className="text-base text-muted">{inviter} invited you to</div>
          <h1 className="mt-1 font-display text-[32px] font-semibold tracking-[-0.02em]">{family.name}</h1>
        </div>
      </div>

      {mine.length > 0 ? (
        <section className="flex flex-col gap-1.5 rounded-[20px] border border-line bg-white p-[22px] text-center">
          <div className="text-sm font-semibold uppercase tracking-[0.06em] text-muted">{mine.length > 1 ? "Your habits" : "Your habit"}</div>
          {mine.map((h) => (
            <div key={h.id}>
              <div className="font-display text-[28px] font-semibold">{h.title}</div>
              <div className="text-[17px] text-muted">{scheduleText(h).toLowerCase()}</div>
            </div>
          ))}
        </section>
      ) : (
        <section className="rounded-[20px] border border-line bg-white p-[22px] text-center text-[17px] text-muted">
          {family.you.kind === "viewer" ? "You can follow along and cheer everyone on." : `${inviter} will set up your habit soon.`}
        </section>
      )}

      {others.length > 0 && (
        <div className="flex flex-col items-center gap-2.5">
          <div className="flex" aria-hidden="true">
            {shown.map((m, i) => (
              <div
                key={m.id}
                className={`flex h-10 w-10 items-center justify-center rounded-full border-[3px] border-paper bg-chip font-semibold ${i ? "-ml-2.5" : ""}`}
              >
                {initial(m.name)}
              </div>
            ))}
          </div>
          <div className="text-center text-[15px] text-muted">
            {listNames(others.map((m) => m.name))} {others.length === 1 ? "is" : "are"} in
          </div>
        </div>
      )}

      <div className="mt-auto flex flex-col gap-3.5">
        <button onClick={onJoin} className="h-[60px] rounded-2xl bg-ink text-[19px] font-semibold text-white active:bg-black">
          I’m in
        </button>
        <ul className="flex justify-center gap-4 text-sm text-muted">
          {["No app", "No password", "No sign-up"].map((t) => (
            <li key={t} className="flex items-center gap-1.5">
              <CheckIcon size={16} />
              {t}
            </li>
          ))}
        </ul>
        <p className="text-center text-[13px] leading-[1.45] text-faint">Just come back to this same link each day.</p>
      </div>
    </Screen>
  );
}

// ----------------------------------------------------- 4 · Their daily check-in

function CheckIn({
  family,
  base,
  onChange,
  onRefresh,
}: {
  family: Family;
  base: string;
  onChange: (h: Habit) => void;
  onRefresh: () => void;
}) {
  const me = family.you;
  const mine = family.habits.filter((h) => h.assigned_user_id === me.user_id && h.active);
  const todayIso = mine[0]?.today.date ?? family.habits[0]?.today.date;
  const weekday = (todayIso ? parseDate(todayIso) : new Date()).toLocaleDateString(undefined, { weekday: "long" });

  const circle = familyToday(family);

  return (
    <Screen className="gap-[22px] px-5 pt-10">
      {mine.length === 0 ? (
        <header className="text-center">
          <div className="text-base text-muted">
            Hi {me.name} · {weekday}
          </div>
          <h1 className="mt-1.5 font-display text-[28px] font-semibold leading-[1.2] tracking-[-0.02em]">
            {me.kind === "viewer" ? "Here’s how everyone is doing." : "Nothing to do yet."}
          </h1>
          {me.kind !== "viewer" && <p className="mt-2 text-[15px] text-muted">{ownerName(family)} will set up your habit soon.</p>}
        </header>
      ) : (
        mine.map((h, i) => (
          <HabitCheckIn key={h.id} h={h} first={i === 0} greeting={`Hi ${me.name} · ${weekday}`} meId={me.user_id} owner={ownerName(family)} base={base} onChange={onChange} />
        ))
      )}

      {circle.length > 0 && (
        <section className="flex flex-col gap-2.5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">Your family today</h2>
            <div className="-my-2 flex">
              <Link to={`${base}/month`} className="px-2 py-2 text-sm text-muted underline">
                This month
              </Link>
              <Link to={`${base}/feed`} className="px-2 py-2 text-sm text-muted underline">
                Feed
              </Link>
            </div>
          </div>
          <ul className="grid grid-cols-4 gap-2">
            {circle.map((p) => (
              <li key={p.id} className="flex flex-col items-center gap-1.5" aria-label={`${p.name}: ${p.done ? "done today" : "not yet"}`}>
                <div className="relative">
                  <Avatar name={p.name} size="lg" />
                  {p.done && (
                    <div className="absolute -bottom-0.5 -right-0.5 flex h-[18px] w-[18px] items-center justify-center rounded-full border-2 border-paper bg-ink text-white">
                      <CheckIcon size={10} strokeWidth={4} />
                    </div>
                  )}
                </div>
                <span className="max-w-full truncate text-[13px]" aria-hidden="true">
                  {p.name}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <button onClick={onRefresh} className="mt-auto py-3 text-sm text-muted">
        Refresh
      </button>
    </Screen>
  );
}

function HabitCheckIn({
  h,
  first,
  greeting,
  meId,
  owner,
  base,
  onChange,
}: {
  h: Habit;
  first: boolean;
  greeting: string;
  meId: number;
  owner: string;
  base: string;
  onChange: (h: Habit) => void;
}) {
  const { busy, error, done, canUndo, checkIn, undo, logMinutes, streakMsg } = useHabitCheckIn(h, meId, owner, onChange);
  const t = h.today;

  const circle = "flex h-[220px] w-[220px] flex-col items-center justify-center gap-2 rounded-full";

  return (
    <>
      <header className="text-center">
        {first && <div className="text-base text-muted">{greeting}</div>}
        <h1 className="mt-1.5 font-display text-[28px] font-semibold leading-[1.2] tracking-[-0.02em]">{checkInQuestion(h.title)}</h1>
      </header>

      <div className="flex justify-center" aria-live="polite">
        {t.status === "before_start" ? (
          <div className={`${circle} border-[3px] border-line bg-white text-center text-lg text-muted`}>Starts {h.start_date}</div>
        ) : t.status === "excused" ? (
          <div className={`${circle} bg-chip text-center`}>
            <span className="font-display text-2xl font-semibold">Rest day</span>
            <span className="text-sm text-muted">No check-in needed</span>
          </div>
        ) : !done ? (
          <button
            type="button"
            onClick={() => checkIn()}
            disabled={busy}
            className={`${circle} border-[3px] border-dashed border-ember bg-white text-ink transition active:scale-[0.98] disabled:opacity-70`}
          >
            <CheckIcon size={44} strokeWidth={2} className="text-ember" />
            <span className="font-display text-2xl font-semibold">{busy ? "Saving…" : "Yes, I did it"}</span>
            <span className="text-sm text-muted">Tap once</span>
          </button>
        ) : canUndo ? (
          <button
            type="button"
            onClick={undo}
            disabled={busy}
            aria-label="Done today. Tap to undo."
            className={`${circle} border-[3px] border-ink bg-ink text-white transition active:scale-[0.98] disabled:opacity-70`}
          >
            <CheckIcon size={48} />
            <span className="font-display text-[26px] font-semibold">{busy ? "Undoing…" : "Nice work!"}</span>
            <span className="text-sm text-field">Tap to undo</span>
          </button>
        ) : (
          <div className={`${circle} border-[3px] border-ink bg-ink text-white`}>
            <CheckIcon size={48} />
            <span className="font-display text-[26px] font-semibold">Done today</span>
          </div>
        )}
      </div>

      {error && (
        <p className="rounded-2xl bg-red-50 p-4 text-base text-red-800" role="alert">
          {error}
        </p>
      )}

      {t.can_log_yesterday && (
        <button
          onClick={() => checkIn(addDays(t.date, -1))}
          disabled={busy}
          className="-my-2 self-center rounded-xl px-4 py-3 text-[15px] font-semibold underline active:bg-chip"
        >
          I did it yesterday too
        </button>
      )}

      <Link to={`${base}/habits/${h.id}`} className="flex flex-col gap-4 rounded-[20px] border border-line bg-white p-[18px] active:bg-paper">
        <div className="flex items-center justify-center gap-2">
          <FlameIcon size={30} className="text-ember" />
          <span className="font-display text-[40px] font-bold leading-none text-ember">{h.streak.current}</span>
          <span className="text-base font-medium text-muted">
            {h.streak.unit === "weeks" ? "week" : "day"} streak
          </span>
        </div>
        <DayDots days={h.recent} big label="Last 7 days" />
        <div className="text-center text-sm text-muted">{streakMsg}</div>
      </Link>

      {done && h.target_minutes && <MinutesPicker h={h} disabled={busy} onPick={logMinutes} />}
    </>
  );
}

export function MinutesPicker({ h, disabled, onPick }: { h: Habit; disabled: boolean; onPick: (m: number) => void }) {
  const options = Array.from(new Set([h.target_minutes ?? 20, 30, 45, 60])).sort((a, b) => a - b);
  return (
    <fieldset className="-mt-2">
      <legend className="mb-2 text-sm font-semibold">How long? <span className="font-normal text-muted">(optional)</span></legend>
      <div className="grid grid-cols-4 gap-2">
        {options.map((m) => {
          const on = h.today.minutes === m;
          return (
            <button
              key={m}
              onClick={() => onPick(m)}
              disabled={disabled}
              aria-pressed={on}
              className={`min-h-11 rounded-[14px] border text-[15px] font-semibold ${on ? "border-ink bg-ink text-white" : "border-field bg-white active:bg-chip"}`}
            >
              {m} min
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}
