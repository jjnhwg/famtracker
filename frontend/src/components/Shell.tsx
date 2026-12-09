import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { paths, useSession } from "../session";
import { CircleCheckIcon, GearIcon, PlusIcon, SparkIcon, TrophyIcon, UsersIcon } from "./Icons";
import { Avatar } from "./Layout";

type Tab = "circle" | "leaderboard" | "checkin" | "habit" | "invite" | "settings";

/** Phone headers' way into Settings: your avatar, top right. */
export function SettingsButton() {
  const session = useSession();
  return (
    <Link to={paths(session).settings} aria-label="Profile and settings" className="flex h-11 w-11 items-center justify-center rounded-full active:bg-chip">
      <Avatar name={session.me.name} face={session.me.face} size="sm" dark />
    </Link>
  );
}

/**
 * Phone: the page alone, full width like the phone boards.
 * Desktop (lg+): the left rail from the desktop boards, page beside it.
 */
export function Shell({ active, children }: { active: Tab; children: ReactNode }) {
  const session = useSession();
  const { me } = session;
  const p = paths(session);
  const owner = me.role === "owner";

  const items: { tab: Tab; to: string; label: string; icon: ReactNode }[] = [
    { tab: "circle", to: p.circle, label: "Everyone today", icon: <UsersIcon /> },
    { tab: "leaderboard", to: p.leaderboard, label: "Leaderboard", icon: <TrophyIcon /> },
    { tab: "checkin", to: p.checkin, label: "My check-in", icon: <CircleCheckIcon /> },
    { tab: "habit", to: p.habit, label: "My habit", icon: <SparkIcon /> },
    ...(owner ? [{ tab: "invite" as Tab, to: p.invite, label: "Invite someone", icon: <PlusIcon size={18} /> }] : []),
  ];

  return (
    <div className="mx-auto min-h-dvh lg:flex lg:max-w-[1280px]">
      <nav aria-label="Main" className="sticky top-0 hidden h-dvh w-[250px] shrink-0 flex-col gap-7 border-r border-line px-6 py-8 lg:flex">
        <div className="flex flex-col gap-1">
          <div className="text-[12px] font-semibold uppercase tracking-[0.08em] text-muted">Your group</div>
          <div className="font-display text-[22px] font-semibold leading-tight">{me.familyName}</div>
        </div>
        <div className="flex flex-col gap-1">
          {items.map((it) => {
            const on = it.tab === active;
            return (
              <Link
                key={it.tab}
                to={it.to}
                aria-current={on ? "page" : undefined}
                className={`flex min-h-11 items-center gap-2.5 rounded-xl px-3 text-[15px] ${on ? "bg-done font-semibold text-on-done" : "font-medium text-ink hover:bg-chip"}`}
              >
                {it.icon}
                {it.label}
              </Link>
            );
          })}
        </div>
        <Link
          to={p.settings}
          aria-current={active === "settings" ? "page" : undefined}
          className={`mt-auto flex items-center gap-2.5 rounded-[14px] border bg-surface p-3 hover:bg-chip ${active === "settings" ? "border-ink" : "border-line"}`}
        >
          <Avatar name={me.name} face={me.face} size="sm" dark />
          <div className="min-w-0 flex-grow">
            <div className="truncate text-sm font-semibold">{me.name}</div>
            <div className="text-[12px] text-muted">{owner ? "Organizer" : "Member"} · Settings</div>
          </div>
          <GearIcon className="shrink-0 text-muted" />
        </Link>
      </nav>
      <main className="mx-auto flex min-h-dvh w-full min-w-0 max-w-[430px] flex-col pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-[env(safe-area-inset-top)] lg:max-w-none lg:flex-1 lg:px-10 lg:pb-12 lg:pt-9">
        {children}
      </main>
    </div>
  );
}
