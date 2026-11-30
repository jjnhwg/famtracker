import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import type { Family, Habit } from "../api";
import { addDays, checkInQuestion, parseDate } from "../api";
import { DayDots } from "../components/DayDots";
import { CheckIcon, FlameIcon } from "../components/Icons";
import { Avatar } from "../components/Layout";
import { MinutesPicker, familyToday, ownerName } from "../pages/MemberHome";
import { useHabitCheckIn } from "../useHabitCheckIn";

/** Desktop artboard "Their daily check-in": the big button in a card, streak and family beside it. */
export function DesktopCheckIn({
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
  const owner = ownerName(family);
  const mine = family.habits.filter((h) => h.assigned_user_id === me.user_id && h.active);
  const todayIso = mine[0]?.today.date ?? family.habits[0]?.today.date;
  const dateLabel = (todayIso ? parseDate(todayIso) : new Date()).toLocaleDateString(undefined, {
    weekday: "long",
    month: "short",
    day: "numeric",
  });
  const familyCard = <FamilyCard family={family} base={base} />;

  return (
    <div className="min-h-dvh bg-paper px-6 py-12">
      <div className="mx-auto flex max-w-[1040px] flex-col gap-8">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div className="text-[13px] font-semibold uppercase tracking-[0.08em] text-muted">{family.name}</div>
          <div className="flex items-center gap-4 text-[15px] text-muted">
            <span>
              Hi {me.name} · {dateLabel}
            </span>
            <button type="button" onClick={onRefresh} className="rounded-lg px-2 py-1 text-sm underline hover:text-ink">
              Refresh
            </button>
          </div>
        </header>

        {mine.length === 0 ? (
          <Row
            main={
              <div className="flex flex-col items-center gap-2 text-center">
                <h1 className="font-display text-[36px] font-semibold leading-[1.15] tracking-[-0.02em]">
                  {me.kind === "viewer" ? "Here’s how everyone is doing." : "Nothing to do yet."}
                </h1>
                {me.kind !== "viewer" && <p className="text-base text-muted">{owner} will set up your habit soon.</p>}
              </div>
            }
            side={familyCard}
          />
        ) : (
          mine.map((h, i) => (
            <HabitRow key={h.id} h={h} meId={me.user_id} owner={owner} base={base} onChange={onChange} extra={i === 0 ? familyCard : null} />
          ))
        )}
      </div>
    </div>
  );
}

function Row({ main, side }: { main: ReactNode; side: ReactNode }) {
  return (
    <div className="flex flex-wrap items-stretch gap-7">
      <section className="flex min-w-0 flex-[3_1_420px] flex-col items-center justify-center gap-7 rounded-3xl border border-line bg-white px-8 py-10 text-center">
        {main}
      </section>
      <aside className="flex min-w-0 flex-[2_1_300px] flex-col gap-4">{side}</aside>
    </div>
  );
}

function HabitRow({
  h,
  meId,
  owner,
  base,
  onChange,
  extra,
}: {
  h: Habit;
  meId: number;
  owner: string;
  base: string;
  onChange: (h: Habit) => void;
  extra: ReactNode;
}) {
  const { busy, error, done, canUndo, checkIn, undo, logMinutes, streakMsg } = useHabitCheckIn(h, meId, owner, onChange);
  const t = h.today;
  const circle = "flex h-60 w-60 flex-col items-center justify-center gap-2 rounded-full";

  const main = (
    <>
      <h1 className="max-w-[440px] font-display text-[36px] font-semibold leading-[1.15] tracking-[-0.02em]">{checkInQuestion(h.title)}</h1>

      <div aria-live="polite">
        {t.status === "before_start" ? (
          <div className={`${circle} border-[3px] border-line bg-white text-lg text-muted`}>Starts {h.start_date}</div>
        ) : t.status === "excused" ? (
          <div className={`${circle} bg-chip`}>
            <span className="font-display text-[26px] font-semibold">Rest day</span>
            <span className="text-sm text-muted">No check-in needed</span>
          </div>
        ) : !done ? (
          <button
            type="button"
            onClick={() => checkIn()}
            disabled={busy}
            className={`${circle} border-[3px] border-dashed border-ember bg-white text-ink transition hover:bg-[#FFF8F4] active:scale-[0.98] disabled:opacity-70`}
          >
            <CheckIcon size={48} strokeWidth={2} className="text-ember" />
            <span className="font-display text-[26px] font-semibold">{busy ? "Saving…" : "Yes, I did it"}</span>
            <span className="text-sm text-muted">Click once</span>
          </button>
        ) : canUndo ? (
          <button
            type="button"
            onClick={undo}
            disabled={busy}
            aria-label="Done today. Click to undo."
            className={`${circle} border-[3px] border-ink bg-ink text-white transition active:scale-[0.98] disabled:opacity-70`}
          >
            <CheckIcon size={52} />
            <span className="font-display text-[28px] font-semibold">{busy ? "Undoing…" : "Nice work!"}</span>
            <span className="text-sm text-field">Click to undo</span>
          </button>
        ) : (
          <div className={`${circle} border-[3px] border-ink bg-ink text-white`}>
            <CheckIcon size={52} />
            <span className="font-display text-[28px] font-semibold">Done today</span>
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
          type="button"
          onClick={() => checkIn(addDays(t.date, -1))}
          disabled={busy}
          className="-my-3 rounded-xl px-4 py-2 text-[15px] font-semibold underline hover:bg-chip"
        >
          I did it yesterday too
        </button>
      )}

      {done && h.target_minutes && (
        <div className="w-full max-w-[420px] text-left">
          <MinutesPicker h={h} disabled={busy} onPick={logMinutes} />
        </div>
      )}
    </>
  );

  const side = (
    <>
      <Link to={`${base}/habits/${h.id}`} className="flex flex-col gap-[18px] rounded-[20px] border border-line bg-white p-[22px] hover:border-field">
        <div className="flex items-center gap-2.5">
          <FlameIcon size={32} className="text-ember" />
          <span className="font-display text-[44px] font-bold leading-none text-ember">{h.streak.current}</span>
          <span className="text-base font-medium text-muted">{h.streak.unit === "weeks" ? "week" : "day"} streak</span>
        </div>
        <DayDots days={h.recent} big label="Last 7 days" />
        <div className="text-sm text-muted">{streakMsg}</div>
      </Link>
      {extra}
    </>
  );

  return <Row main={main} side={side} />;
}

function FamilyCard({ family, base }: { family: Family; base: string }) {
  const circle = familyToday(family);
  if (circle.length === 0) return null;
  return (
    <section className="flex flex-col gap-3 rounded-[20px] border border-line bg-white p-[22px]">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold">Your family today</h2>
        <div className="-my-2 flex text-sm text-muted">
          <Link to={`${base}/month`} className="px-2 py-2 underline hover:text-ink">
            This month
          </Link>
          <Link to={`${base}/feed`} className="px-2 py-2 underline hover:text-ink">
            Feed
          </Link>
        </div>
      </div>
      <ul className="flex flex-col gap-3">
        {circle.map((p) => (
          <li key={p.id} className="flex items-center gap-3">
            <Avatar name={p.name} size="sm" />
            <span className="flex-grow text-[15px]">{p.name}</span>
            <span className={`inline-flex items-center gap-1 text-[13px] font-semibold ${p.done ? "text-ink" : "text-muted"}`}>
              {p.done ? (
                <>
                  Done <CheckIcon size={14} />
                </>
              ) : (
                "Not yet"
              )}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
