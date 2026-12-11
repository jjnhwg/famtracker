import { useState } from "react";
import { Link } from "react-router-dom";
import type { MemberSummary } from "../api";
import { forHabit, habitLabel, habitsCovered, habitsOf, lastSevenDays, restReason } from "../api";
import { WeekDots } from "../components/Habit";
import { BackIcon, CheckIcon, FlameIcon, ForwardIcon, PlusIcon, TrophyIcon } from "../components/Icons";
import { Avatar, ErrorBox, Spinner, primaryBtn } from "../components/Layout";
import { SettingsButton, Shell } from "../components/Shell";
import { paths, useSession } from "../session";
import { useLinks, useSummary } from "../useSummary";

/** Design 1 / H "Your circle": everyone's habits, each with its own streak and last 7 days, on one screen. */
export default function Circle() {
  const session = useSession();
  const { me } = session;
  const p = paths(session);
  const owner = me.role === "owner";
  const { summary, error, load } = useSummary(me.familyId);
  const { links } = useLinks(me);
  const [nudged, setNudged] = useState<Record<string, boolean>>({});

  if (!summary) {
    return (
      <Shell active="circle">
        {error ? <div className="px-5 pt-10"><ErrorBox message={error} onRetry={load} /></div> : <Spinner />}
      </Shell>
    );
  }

  // You first, then whoever still needs to check in, then the rest.
  const order = (m: MemberSummary) => (m.userId === me.userId ? 0 : m.today === "pending" ? 1 : 2);
  const members = [...summary.members].sort((a, b) => order(a) - order(b) || b.streak.current - a.streak.current);
  // Count habits, not people: Mom with 1 of 2 done isn't "done", but isn't zero either.
  const counts = members.map(habitsCovered);
  const doneCount = counts.reduce((s, c) => s + c.covered, 0);
  const total = counts.reduce((s, c) => s + c.total, 0);
  const pct = total ? Math.round((100 * doneCount) / total) : 0;
  const dateText = new Date(`${summary.today}T12:00:00`).toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" });
  const mine = members.find((m) => m.userId === me.userId);

  return (
    <Shell active="circle">
      <header className="flex flex-col gap-3.5 px-5 pb-3 pt-7 lg:gap-4 lg:p-0 lg:pb-7">
        <div className="flex items-center justify-between lg:hidden">
          <div className="flex items-center gap-1">
            {!owner && (
              <Link to={p.checkin} aria-label="Back to my check-in" className="-ml-3 flex h-11 w-11 items-center justify-center rounded-full active:bg-chip">
                <BackIcon />
              </Link>
            )}
            <div className="text-[13px] font-semibold uppercase tracking-[0.08em] text-muted">{me.familyName}</div>
          </div>
          <div className="flex items-center gap-1">
            <Link to={p.leaderboard} aria-label="Leaderboard" className="flex h-11 w-11 items-center justify-center rounded-full border border-line bg-surface active:bg-chip">
              <TrophyIcon />
            </Link>
            {owner && (
              <Link to={p.invite} aria-label="Invite someone" className="flex h-11 w-11 items-center justify-center rounded-full border border-line bg-surface active:bg-chip">
                <PlusIcon />
              </Link>
            )}
            <SettingsButton />
          </div>
        </div>
        <div className="flex flex-col gap-3.5 lg:flex-row lg:flex-wrap lg:items-end lg:justify-between lg:gap-4">
          <div className="flex items-end justify-between lg:block">
            <div>
              <h1 className="font-display text-[34px] font-semibold leading-tight tracking-[-0.02em] lg:text-[40px]">Today</h1>
              <div className="mt-0.5 text-[15px] text-muted lg:text-base">{dateText}</div>
            </div>
            <div className="text-right lg:hidden">
              <div className="font-display text-[22px] font-semibold">
                {doneCount} of {total}
              </div>
              <div className="text-[13px] text-muted">habits done</div>
            </div>
          </div>
          <div className="flex flex-col gap-2 lg:w-[320px]">
            <div className="hidden justify-between text-sm lg:flex">
              <span className="font-semibold">
                {doneCount} of {total} habits done today
              </span>
              <span className="text-muted">{pct}%</span>
            </div>
            <div className="h-2 overflow-hidden rounded bg-line" role="progressbar" aria-label="Done today" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
              <div className="h-2 rounded bg-done transition-[width]" style={{ width: `${pct}%` }} />
            </div>
          </div>
        </div>
      </header>

      <section aria-label="Everyone today" className="grid flex-grow content-start gap-2.5 px-4 pb-4 pt-2 lg:grid-cols-[repeat(auto-fill,minmax(270px,1fr))] lg:gap-3.5 lg:p-0">
        {members.map((m) => (
          <PersonCard
            key={m.userId}
            m={m}
            today={summary.today}
            isMe={m.userId === me.userId}
            personHref={`/family/${m.userId}`}
            checkinHref={m.userId === me.userId ? p.checkin : undefined}
            nudge={
              owner && m.userId !== me.userId && links[m.userId]
                ? { href: smsNudge(m, links[m.userId]), sent: !!nudged[m.userId], onSend: () => setNudged((n) => ({ ...n, [m.userId]: true })) }
                : undefined
            }
          />
        ))}

        {members.length === 1 && owner && (
          <div className="flex flex-col items-center gap-3 rounded-[18px] border-2 border-dashed border-field px-5 py-8 text-center">
            <div className="font-display text-xl font-semibold">It’s just you so far</div>
            <p className="text-[15px] text-muted">Invite someone. They’ll get a link, no app or password, and show up here with their streak.</p>
            <Link to={p.invite} className={`${primaryBtn} mt-1 w-auto px-6`}>
              <PlusIcon size={18} />
              Invite your first person
            </Link>
          </div>
        )}
      </section>

      <footer className="px-4 pb-2 pt-2 lg:hidden">
        {mine?.today === "pending" ? (
          <Link to={p.checkin} className={primaryBtn}>
            <CheckIcon size={18} />
            Check in today
          </Link>
        ) : owner ? (
          <Link to={p.invite} className={primaryBtn}>
            <PlusIcon size={18} />
            Invite someone
          </Link>
        ) : null}
      </footer>
    </Shell>
  );
}

function smsNudge(m: MemberSummary, link: string): string {
  const habits = habitsOf(m);
  const h = habits.find((x) => forHabit(m, x.key).today === "pending") ?? habits[0];
  const what = h ? habitLabel(h).toLowerCase() : "check in";
  const text = `Hi ${m.name}! Just a nudge: don't forget to ${what} today so your streak keeps going. ${link}`;
  return `sms:?&body=${encodeURIComponent(text)}`;
}

/** Board H: a person, then one row per habit, each with its own status, week and streak. */
function PersonCard({
  m,
  today,
  isMe,
  personHref,
  checkinHref,
  nudge,
}: {
  m: MemberSummary;
  today: string;
  isMe: boolean;
  personHref: string;
  checkinHref?: string;
  nudge?: { href: string; sent: boolean; onSend: () => void };
}) {
  const habits = habitsOf(m);
  const { covered, total } = habitsCovered(m);
  const summary =
    total === 0
      ? "No habit picked yet"
      : m.today === "rest" && covered === total
        ? "Rest day"
        : total === 1
          ? covered
            ? "Done today"
            : "Not yet today"
          : `${covered} of ${total} done today`;

  const top = (
    <>
      <Avatar name={m.name} face={m.face} dark={isMe} />
      <div className="min-w-0 flex-grow">
        <div className="text-base font-semibold">{isMe ? "You" : m.name}</div>
        <div className={`text-[13px] ${total ? "text-muted" : "italic text-faint"}`}>{summary}</div>
      </div>
    </>
  );

  return (
    <article className="flex flex-col gap-3 rounded-[18px] border border-line bg-surface px-4 py-3.5 lg:p-[18px]">
      <div className="flex items-center gap-3">
        <Link to={personHref} className="-m-1 flex min-w-0 flex-grow items-center gap-3 rounded-xl p-1 hover:bg-chip active:bg-chip" aria-label={isMe ? "See how I'm doing" : `See how ${m.name} is doing`}>
          {top}
          <ForwardIcon size={18} className="shrink-0 text-faint" />
        </Link>
        {covered < total && <Action m={m} isMe={isMe} checkinHref={checkinHref} nudge={nudge} />}
      </div>

      {habits.length > 0 && (
        <ul className="flex flex-col gap-2.5">
          {habits.map((h) => {
            const v = forHabit(m, h.key);
            const n = v.streak.current;
            const reason = restReason(m, h.key, today);
            return (
              <li key={h.key} className="flex items-center gap-2.5 rounded-[14px] bg-paper px-3 py-2.5">
                <TodayMark today={v.today} />
                <div className="flex min-w-0 flex-grow flex-col gap-1.5">
                  <div className="truncate text-sm font-semibold">{habitLabel(h)}</div>
                  {reason && (
                    <div className="break-words text-[13px] italic text-muted">
                      <span className="sr-only">Rest day because: </span>“{reason}”
                    </div>
                  )}
                  <WeekDots days={lastSevenDays(v, today)} mini />
                </div>
                <div className="flex shrink-0 items-center gap-[3px]" aria-label={`${n} day streak`}>
                  <FlameIcon size={16} className={n > 0 ? "text-ember" : "text-faint"} />
                  <span aria-hidden="true" className={`font-display text-[17px] font-bold ${n > 0 ? "text-ember" : "text-faint"}`}>{n}</span>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </article>
  );
}

function TodayMark({ today }: { today: MemberSummary["today"] }) {
  if (today === "done")
    return (
      <span role="img" aria-label="Done today" className="flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-full bg-done text-on-done">
        <CheckIcon size={14} strokeWidth={3} />
      </span>
    );
  if (today === "rest")
    return (
      <span role="img" aria-label="Rest day" className="flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-full bg-chip text-[12px] font-semibold text-muted">
        z
      </span>
    );
  return <span role="img" aria-label="Not done yet today" className="h-[26px] w-[26px] shrink-0 rounded-full border-2 border-dashed border-ember" />;
}

const pill = "inline-flex min-h-9 shrink-0 items-center gap-1 rounded-full px-3 text-[13px] font-semibold";

/** Shown while something is still left today: check in (you), or nudge them (organizer). */
function Action({ m, isMe, checkinHref, nudge }: { m: MemberSummary; isMe: boolean; checkinHref?: string; nudge?: { href: string; sent: boolean; onSend: () => void } }) {
  if (isMe && checkinHref)
    return (
      <Link to={checkinHref} className={`${pill} bg-done text-on-done`}>
        Check in
      </Link>
    );
  if (nudge)
    return (
      <a href={nudge.href} onClick={nudge.onSend} aria-label={`Send ${m.name} a nudge`} className={`${pill} border border-ember bg-surface text-ember active:bg-chip`}>
        {nudge.sent ? "Nudged ✓" : "Nudge"}
      </a>
    );
  return null;
}
