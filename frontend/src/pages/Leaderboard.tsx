import { useState } from "react";
import { Link } from "react-router-dom";
import type { MemberSummary } from "../api";
import { habitsOf } from "../api";
import { BackIcon, CrownIcon } from "../components/Icons";
import { asFace, FaceSvg } from "../components/Face";
import { Avatar, ErrorBox, Spinner } from "../components/Layout";
import { SettingsButton, Shell } from "../components/Shell";
import { paths, useSession } from "../session";
import { useSummary } from "../useSummary";

/**
 * Design "Leaderboard": a podium for the top three, then everyone ranked.
 *
 * There's no per-day history yet, so instead of the design's "This month"
 * the tabs rank by what the consumers actually save: progress toward this
 * week's goals (Leaderboard Service), the current streak and the best streak
 * (Streak Service).
 */

type TabKey = "week" | "streak" | "best";

interface Tab {
  key: TabKey;
  label: string;
  score: (m: MemberSummary) => number;
  fmt: (m: MemberSummary) => string;
  cheer: (m: MemberSummary) => string;
}

const days = (n: number) => `${n} ${n === 1 ? "day" : "days"}`;

/** Average progress toward each habit's weekly goal (daily target × 7), 0–100. */
export function weekPct(m: MemberSummary): number {
  const habits = habitsOf(m);
  if (!habits.length) return 0;
  const sum = habits.reduce((acc, h) => acc + Math.min(1, (m.week[h.key] ?? 0) / (h.target * 7)), 0);
  return Math.round((100 * sum) / habits.length);
}

const TABS: Tab[] = [
  {
    key: "week",
    label: "This week",
    score: weekPct,
    fmt: (m) => (habitsOf(m).length ? `${weekPct(m)}% of goal` : "No habit yet"),
    cheer: (m) => `Nice going, ${m.name}! You're at ${weekPct(m)}% of your goal this week. Keep it up!`,
  },
  {
    key: "streak",
    label: "Streaks",
    score: (m) => m.streak.current,
    fmt: (m) => days(m.streak.current),
    cheer: (m) =>
      m.streak.current > 0
        ? `${m.name}, ${days(m.streak.current)} in a row! Keep it going!`
        : `Hey ${m.name}, today's a great day to start a new streak. You've got this!`,
  },
  {
    key: "best",
    label: "Best ever",
    score: (m) => m.streak.best,
    fmt: (m) => days(m.streak.best),
    cheer: (m) => `${m.name}, your best streak is ${days(m.streak.best)}. Let's beat it!`,
  },
];

// Podium shows 2nd, 1st, 3rd left to right; sized by place.
const PODIUM_ORDER = [1, 0, 2];
const PLACE = [
  { avatar: "h-[72px] w-[72px] text-[22px] lg:h-[88px] lg:w-[88px] lg:text-[28px]", block: "h-28 lg:h-[150px]", fill: "bg-done text-on-done" },
  { avatar: "h-[60px] w-[60px] text-[22px] lg:h-[72px] lg:w-[72px] lg:text-[28px]", block: "h-[84px] lg:h-28", fill: "bg-well text-ink" },
  { avatar: "h-14 w-14 text-[22px] lg:h-[68px] lg:w-[68px] lg:text-[28px]", block: "h-16 lg:h-[86px]", fill: "bg-chip text-ink" },
];
const AVATAR_BG = ["bg-avatar-1", "bg-avatar-2", "bg-avatar-3", "bg-avatar-4", "bg-avatar-5"];

export default function Leaderboard() {
  const session = useSession();
  const { me } = session;
  const p = paths(session);
  const { summary, error, load } = useSummary(me.familyId);
  const [tabKey, setTabKey] = useState<TabKey>("week");
  const [cheered, setCheered] = useState<Record<string, boolean>>({});

  if (!summary) {
    return (
      <Shell active="leaderboard">
        {error ? <div className="px-5 pt-10"><ErrorBox message={error} onRetry={load} /></div> : <Spinner />}
      </Shell>
    );
  }

  const tab = TABS.find((t) => t.key === tabKey)!;
  const sorted = [...summary.members].sort(
    (a, b) => tab.score(b) - tab.score(a) || b.streak.current - a.streak.current || a.name.localeCompare(b.name),
  );
  // Ties share a rank (1, 1, 3).
  const ranked = sorted.map((m) => ({ m, rank: sorted.findIndex((o) => tab.score(o) === tab.score(m)) + 1 }));
  const max = Math.max(1, ...sorted.map(tab.score));
  const podium = PODIUM_ORDER.filter((i) => i < ranked.length).map((i) => ({ ...ranked[i], place: i }));

  const withHabit = summary.members.filter((m) => habitsOf(m).length);
  const familyPct = withHabit.length ? Math.round(withHabit.reduce((a, m) => a + weekPct(m), 0) / withHabit.length) : 0;
  const colorOf = (userId: string) => AVATAR_BG[summary.members.findIndex((m) => m.userId === userId) % AVATAR_BG.length];

  return (
    <Shell active="leaderboard">
      <header className="flex flex-col gap-1 px-5 pb-2 pt-7 lg:flex-row lg:flex-wrap lg:items-end lg:justify-between lg:gap-4 lg:p-0 lg:pb-6">
        <div className="flex items-center justify-between lg:hidden">
          <div className="flex items-center gap-1">
            <Link to={p.circle} aria-label="Back to everyone" className="-ml-3 flex h-11 w-11 items-center justify-center rounded-full active:bg-chip">
              <BackIcon />
            </Link>
            <div className="text-[13px] font-semibold uppercase tracking-[0.08em] text-muted">{me.familyName}</div>
          </div>
          <SettingsButton />
        </div>
        <div>
          <h1 className="font-display text-[32px] font-extrabold leading-tight lg:text-[40px]">Leaderboard</h1>
          <div className="mt-0.5 hidden text-base text-muted lg:block">See how everyone’s doing, then cheer each other on.</div>
        </div>
        <div className="pt-2 lg:w-[420px] lg:pt-0">
          <div role="tablist" aria-label="Rank by" className="grid grid-cols-3 gap-1 rounded-[14px] bg-well p-1">
            {TABS.map((t) => {
              const on = t.key === tabKey;
              return (
                <button
                  key={t.key}
                  type="button"
                  role="tab"
                  aria-selected={on}
                  onClick={() => setTabKey(t.key)}
                  className={`min-h-11 rounded-[10px] text-sm ${on ? "bg-surface font-bold text-ink shadow-[0_1px_2px_rgba(0,0,0,0.08)]" : "font-semibold text-muted"}`}
                >
                  {t.label}
                </button>
              );
            })}
          </div>
        </div>
      </header>

      <div className="flex flex-col gap-4 px-4 pb-4 lg:flex-row lg:flex-wrap lg:items-stretch lg:gap-6 lg:p-0">
        <section
          aria-label="Top three"
          className="flex flex-col justify-end pt-4 lg:min-w-0 lg:flex-[1_1_380px] lg:rounded-[22px] lg:border lg:border-line lg:bg-surface lg:px-6 lg:pt-7"
        >
          <ol className="grid grid-cols-3 items-end gap-2 lg:gap-3">
            {podium.map(({ m, rank, place }) => {
              const s = PLACE[place];
              const isMe = m.userId === me.userId;
              return (
                <li key={m.userId} className="flex flex-col items-center gap-2 lg:gap-2.5">
                  {place === 0 && <CrownIcon className="text-ember" />}
                  <div
                    aria-hidden="true"
                    className={`flex shrink-0 items-center justify-center rounded-full font-display font-extrabold text-ink ${s.avatar} ${colorOf(m.userId)} ${
                      place === 0 ? "shadow-[0_0_0_3px_rgb(var(--surface)),0_0_0_5px_rgb(var(--ember))]" : "shadow-[0_0_0_3px_rgb(var(--surface)),0_0_0_5px_rgb(var(--line))]"
                    }`}
                  >
                    {asFace(m.face) ? <FaceSvg face={asFace(m.face)!} className="h-full w-full" /> : (m.name.trim()[0] ?? "?").toUpperCase()}
                  </div>
                  <div className="min-w-0 max-w-full text-center">
                    <div className="truncate text-[15px] font-bold lg:text-[17px]">{isMe ? "You" : m.name}</div>
                    <div className="font-display text-[15px] font-extrabold text-ember lg:text-[17px]">{tab.fmt(m)}</div>
                  </div>
                  <div
                    className={`flex w-full items-start justify-center rounded-b-[4px] rounded-t-[14px] pt-2.5 font-display text-2xl font-extrabold lg:rounded-b-none lg:rounded-t-2xl lg:pt-3 lg:text-[30px] ${s.block} ${s.fill}`}
                  >
                    <span className="sr-only">Rank </span>
                    {rank}
                  </div>
                </li>
              );
            })}
          </ol>
        </section>

        <section aria-label="Full ranking" className="lg:min-w-0 lg:flex-[1_1_380px]">
          <ol className="flex flex-col gap-2 lg:gap-2.5">
            {ranked.map(({ m, rank }, i) => {
              const isMe = m.userId === me.userId;
              const pct = Math.round((100 * tab.score(m)) / max);
              return (
                <li
                  key={m.userId}
                  className={`items-center gap-3 rounded-2xl bg-surface px-3.5 py-3 lg:gap-3.5 lg:px-4 ${i < 3 ? "hidden lg:flex" : "flex"} ${
                    isMe ? "border-2 border-done" : "border border-line"
                  }`}
                >
                  <span className="w-[22px] shrink-0 font-display text-[17px] font-extrabold text-muted lg:w-5 lg:text-lg">{rank}</span>
                  <Avatar name={m.name} face={m.face} />
                  <div className="flex min-w-0 flex-grow flex-col gap-0.5 lg:gap-1.5">
                    <div className="flex flex-col lg:flex-row lg:justify-between lg:gap-2">
                      <span className="truncate text-[15px] font-bold">{isMe ? "You" : m.name}</span>
                      <span className="text-[13px] text-muted lg:text-sm lg:font-semibold">{tab.fmt(m)}</span>
                    </div>
                    <div
                      className="hidden h-2 overflow-hidden rounded bg-well lg:block"
                      role="progressbar"
                      aria-label={`${isMe ? "Your" : `${m.name}'s`} score`}
                      aria-valuenow={pct}
                      aria-valuemin={0}
                      aria-valuemax={100}
                    >
                      <div className="h-2 rounded bg-done transition-[width]" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                  {isMe ? (
                    <span className="min-w-24 shrink-0 text-center text-[13px] font-bold text-muted">That’s you</span>
                  ) : (
                    <a
                      href={`sms:?&body=${encodeURIComponent(tab.cheer(m))}`}
                      onClick={() => setCheered((c) => ({ ...c, [m.userId]: true }))}
                      className="inline-flex min-h-9 min-w-24 shrink-0 items-center justify-center rounded-full border border-done bg-surface px-3 text-[13px] font-bold text-done active:bg-chip"
                    >
                      {cheered[m.userId] ? "Cheered ✓" : "Cheer on"}
                    </a>
                  )}
                </li>
              );
            })}
          </ol>
        </section>
      </div>

      <section className="mx-4 mt-1.5 flex flex-wrap items-center justify-between gap-3 rounded-[18px] bg-done px-[18px] py-4 text-on-done lg:mx-0 lg:mt-6 lg:gap-4 lg:rounded-[20px] lg:px-6 lg:py-5">
        <div>
          <div className="text-[13px] font-semibold lg:text-sm">Whole family, this week</div>
          <div className="font-display text-[26px] font-extrabold lg:text-[32px]">{familyPct}% of goals</div>
        </div>
        <div className="flex max-w-[150px] flex-col gap-2 text-right text-[13px] lg:max-w-[520px] lg:flex-[1_1_260px] lg:text-left lg:text-sm">
          <div className="hidden h-2.5 overflow-hidden rounded-[5px] bg-white/30 lg:block" aria-hidden="true">
            <div className="h-2.5 bg-on-done" style={{ width: `${familyPct}%` }} />
          </div>
          <div>Everyone wins when the family number goes up.</div>
        </div>
      </section>
    </Shell>
  );
}
