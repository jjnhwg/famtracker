import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import type { Family, Habit } from "../api";
import { api, parseDate } from "../api";
import { DayDots } from "../components/DayDots";
import { FlameIcon, PlusIcon } from "../components/Icons";
import { Avatar, ErrorBox, Page, Screen, Spinner, primaryBtn } from "../components/Layout";
import { TodayAction, habitLine, nameFor } from "../components/TodayAction";
import { DesktopDashboard } from "../desktop/Dashboard";
import { useFamily } from "../useFamily";
import { useIsDesktop } from "../useIsDesktop";

/**
 * "/" decides who you are: owner → owner home; member with a saved cookie →
 * their private link page; signed in without a group yet → name your group;
 * nobody → sign in.
 */
export default function Home() {
  const navigate = useNavigate();
  const [who, setWho] = useState<"owner" | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const me = await api.me();
        if (me?.kind === "owner") {
          if (me.family_id == null) return navigate("/setup", { replace: true });
          return setWho("owner");
        }
        if (me?.member_token) return navigate(`/m/${me.member_token}`, { replace: true });
        navigate("/login", { replace: true });
      } catch {
        navigate("/login", { replace: true });
      }
    })();
  }, [navigate]);

  return who === "owner" ? <OwnerHome /> : <Spinner />;
}

/** Design: "1 · Your circle (what you see)". */
function OwnerHome() {
  const { family, setFamily, error, reload } = useFamily();
  const navigate = useNavigate();
  const desktop = useIsDesktop();

  if (error) return <Page title="Home"><ErrorBox message={error} onRetry={reload} /></Page>;
  if (!family) return <Spinner />;

  const active = family.habits.filter((h) => h.active);
  const paused = family.habits.filter((h) => !h.active);
  const counted = active.filter((h) => h.today.status !== "before_start");
  const done = counted.filter((h) => h.today.status === "done").length;
  const pct = counted.length ? Math.round((done / counted.length) * 100) : 0;
  const todayIso = active[0]?.today.date;
  const today = todayIso ? parseDate(todayIso) : new Date();
  const updateHabit = (h: Habit) => setFamily({ ...family, habits: family.habits.map((x) => (x.id === h.id ? h : x)) });

  async function signOut() {
    await api.logout();
    navigate("/login", { replace: true });
  }

  const others = family.members.filter((m) => m.role !== "owner");
  if (others.length === 0 && active.length === 0 && paused.length === 0) {
    return <EmptyGroup family={family} onSignOut={signOut} />;
  }
  if (desktop) return <DesktopDashboard family={family} onChange={updateHabit} />;

  return (
    <Screen>
      <header className="flex flex-col gap-3.5 px-5 pb-3 pt-7">
        <div className="flex items-center justify-between">
          <div className="text-[13px] font-semibold uppercase tracking-[0.08em] text-muted">{family.name}</div>
          <Link
            to="/invite"
            aria-label="Invite someone"
            className="flex h-11 w-11 items-center justify-center rounded-full border border-line bg-white active:bg-chip"
          >
            <PlusIcon />
          </Link>
        </div>
        <div className="flex items-end justify-between">
          <div>
            <h1 className="font-display text-[34px] font-semibold leading-tight tracking-[-0.02em]">Today</h1>
            <div className="mt-0.5 text-[15px] text-muted">
              {today.toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" })}
            </div>
          </div>
          {counted.length > 0 && (
            <div className="text-right">
              <div className="font-display text-[22px] font-semibold">
                {done} of {counted.length}
              </div>
              <div className="text-[13px] text-muted">done today</div>
            </div>
          )}
        </div>
        {counted.length > 0 && (
          <div
            className="h-2 overflow-hidden rounded bg-line"
            role="progressbar"
            aria-label="Done today"
            aria-valuenow={done}
            aria-valuemin={0}
            aria-valuemax={counted.length}
          >
            <div className="h-2 rounded bg-ink transition-[width]" style={{ width: `${pct}%` }} />
          </div>
        )}
      </header>

      <main className="flex flex-grow flex-col gap-2.5 px-4 pb-4 pt-2">
        {active.length === 0 ? (
          <EmptyCircle hasPeople={others.length > 0} />
        ) : (
          active.map((h) => <HabitCard key={h.id} h={h} family={family} onChange={updateHabit} />)
        )}

        {paused.length > 0 && (
          <section className="mt-4">
            <h2 className="mb-2 px-1 text-[13px] font-semibold uppercase tracking-[0.08em] text-muted">Paused</h2>
            <ul className="flex flex-col gap-2">
              {paused.map((h) => (
                <li key={h.id}>
                  <Link to={`/habits/${h.id}`} className="block rounded-[14px] border border-line bg-white px-4 py-3 text-[15px] active:bg-chip">
                    <span className="font-semibold">{nameFor(h, family)}</span> <span className="text-muted">· {h.title}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
      </main>

      <footer className="flex flex-col gap-3 px-4 pt-2">
        <Link to="/invite" className={primaryBtn}>
          <PlusIcon size={18} />
          Invite someone
        </Link>
        <nav className="flex flex-wrap justify-center gap-1 text-sm text-muted" aria-label="More">
          {active.length > 0 && (
            <Link to="/month" className="rounded-lg px-3 py-2.5 active:bg-chip">This month</Link>
          )}
          <Link to="/family" className="rounded-lg px-3 py-2.5 active:bg-chip">People &amp; links</Link>
          <Link to="/feed" className="rounded-lg px-3 py-2.5 active:bg-chip">Feed</Link>
          <button onClick={signOut} className="rounded-lg px-3 py-2.5 active:bg-chip">Sign out</button>
        </nav>
      </footer>
    </Screen>
  );
}

function HabitCard({ h, family, onChange }: { h: Habit; family: Family; onChange: (h: Habit) => void }) {
  const name = nameFor(h, family);
  const mine = h.assigned_user_id === family.you.user_id;
  const member = family.members.find((m) => m.id === h.assigned_user_id);
  const unit = h.streak.unit === "weeks" ? (h.streak.current === 1 ? "week" : "weeks") : h.streak.current === 1 ? "day" : "days";

  return (
    <article className="flex flex-col gap-3 rounded-[18px] border border-line bg-white px-4 py-3.5">
      <Link to={`/habits/${h.id}`} className="-m-1 flex items-center gap-3 rounded-xl p-1 active:bg-paper">
        <Avatar name={name === "You" ? family.you.name : name} />
        <div className="min-w-0 flex-grow">
          <div className="text-base font-semibold">{name}</div>
          <div className="truncate text-sm text-muted">{habitLine(h)}</div>
        </div>
        <div className="flex shrink-0 items-center gap-1" aria-label={`${h.streak.current} ${unit} in a row`}>
          <FlameIcon className="text-ember" />
          <span className="font-display text-xl font-bold text-ember">{h.streak.current}</span>
          <span className="text-xs text-muted">{unit}</span>
        </div>
      </Link>
      <div className="flex items-center justify-between gap-2">
        <DayDots days={h.recent} label="Last 7 days" />
        <TodayAction h={h} mine={mine} member={member} onChange={onChange} />
      </div>
    </article>
  );
}

/** Design C: "Empty group, invite first person". Shown until anyone else (or any habit) exists. */
function EmptyGroup({ family, onSignOut }: { family: Family; onSignOut: () => void }) {
  const step = "flex items-center gap-3 text-[15px]";
  const num = "flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-ink text-[13px] font-semibold text-white";
  return (
    <Screen>
      <header className="flex flex-col gap-3.5 px-5 pb-3 pt-7">
        <div className="text-[13px] font-semibold uppercase tracking-[0.08em] text-muted">{family.name}</div>
        <div>
          <h1 className="font-display text-[34px] font-semibold leading-tight tracking-[-0.02em]">Your group is ready</h1>
          <div className="mt-1 text-[15px] text-muted">Now bring someone in.</div>
        </div>
      </header>

      <main className="flex flex-grow flex-col gap-3 px-4 pb-4 pt-2">
        <article className="flex items-center gap-3 rounded-[18px] border border-line bg-white px-4 py-3.5">
          <Avatar name={family.you.name} />
          <div className="flex-grow">
            <div className="text-base font-semibold">You</div>
            <div className="text-sm text-muted">No habit yet</div>
          </div>
          <Link
            to={`/habits/new?for=${family.you.user_id}`}
            className="flex min-h-9 items-center rounded-full border border-field px-3 text-[13px] font-semibold active:bg-chip"
          >
            Add mine
          </Link>
        </article>

        <section className="flex flex-col items-center gap-3.5 rounded-[18px] border-2 border-dashed border-field px-5 py-7 text-center">
          <div className="flex" aria-hidden="true">
            <div className="h-11 w-11 rounded-full border-2 border-dashed border-ember bg-white" />
            <div className="-ml-3 h-11 w-11 rounded-full border-2 border-dashed border-ring bg-white" />
            <div className="-ml-3 h-11 w-11 rounded-full border-2 border-dashed border-ring bg-white" />
          </div>
          <h2 className="font-display text-xl font-semibold">No one else here yet</h2>
          <p className="text-[15px] leading-[1.45] text-muted">Invite your first person. They get a link by text and tap once to join.</p>
          <Link to="/invite" className={`${primaryBtn} h-[54px] self-stretch`}>
            <PlusIcon size={18} />
            Invite your first person
          </Link>
        </section>

        <section className="flex flex-col gap-3.5 px-1 py-2">
          <h2 className="text-sm font-semibold">How it works</h2>
          <ol className="flex flex-col gap-3">
            <li className={step}>
              <span className={num}>1</span>
              Pick their habit and send a link
            </li>
            <li className={step}>
              <span className={num}>2</span>
              They tap “I’m in”, with no app needed
            </li>
            <li className={step}>
              <span className={num}>3</span>
              See everyone’s streaks right here
            </li>
          </ol>
        </section>
      </main>

      <footer className="flex justify-center px-4">
        <button onClick={onSignOut} className="rounded-lg px-3 py-2.5 text-sm text-muted active:bg-chip">
          Sign out
        </button>
      </footer>
    </Screen>
  );
}

function EmptyCircle({ hasPeople }: { hasPeople: boolean }) {
  return (
    <div className="flex flex-col gap-2 rounded-[18px] border border-line bg-white p-5">
      <h2 className="font-display text-xl font-semibold">{hasPeople ? "No habits yet" : "Your circle is empty"}</h2>
      <p className="text-[15px] leading-relaxed text-muted">
        {hasPeople
          ? "Pick a habit for someone and they'll see it on their link."
          : "Invite someone with a link. They don't download anything or make an account."}
      </p>
      {hasPeople && (
        <Link to="/habits/new" className="mt-1 text-[15px] font-semibold underline">
          Create a habit
        </Link>
      )}
    </div>
  );
}
