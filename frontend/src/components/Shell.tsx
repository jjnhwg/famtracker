import type { ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../api";
import { paths, useSession } from "../session";
import { CircleCheckIcon, PlusIcon, SparkIcon, UsersIcon } from "./Icons";
import { Avatar } from "./Layout";

type Tab = "circle" | "checkin" | "habit" | "invite";

/**
 * Phone: the page alone, full width like the phone boards.
 * Desktop (lg+): the left rail from the desktop boards, page beside it.
 */
export function Shell({ active, children }: { active: Tab; children: ReactNode }) {
  const session = useSession();
  const { me, base } = session;
  const p = paths(session);
  const navigate = useNavigate();
  const owner = me.role === "owner";

  const items: { tab: Tab; to: string; label: string; icon: ReactNode }[] = [
    { tab: "circle", to: p.circle, label: "Everyone today", icon: <UsersIcon /> },
    { tab: "checkin", to: p.checkin, label: "My check-in", icon: <CircleCheckIcon /> },
    { tab: "habit", to: p.habit, label: "My habit", icon: <SparkIcon /> },
    ...(owner ? [{ tab: "invite" as Tab, to: p.invite, label: "Invite someone", icon: <PlusIcon size={18} /> }] : []),
  ];

  async function signOut() {
    await api.logout();
    navigate("/login", { replace: true });
  }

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
        <div className="mt-auto flex flex-col gap-2">
          <div className="flex items-center gap-2.5 rounded-[14px] border border-line bg-surface p-3">
            <Avatar name={me.name} size="sm" dark />
            <div className="min-w-0">
              <div className="truncate text-sm font-semibold">{me.name}</div>
              <div className="text-[12px] text-muted">{owner ? "Organizer" : "Member"}</div>
            </div>
          </div>
          {owner && !base && (
            <button onClick={signOut} className="self-start rounded-lg px-3 py-2 text-sm text-muted hover:bg-chip">
              Sign out
            </button>
          )}
        </div>
      </nav>
      <main className="mx-auto flex min-h-dvh w-full min-w-0 max-w-[430px] flex-col pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-[env(safe-area-inset-top)] lg:max-w-none lg:flex-1 lg:px-10 lg:pb-12 lg:pt-9">
        {children}
      </main>
    </div>
  );
}
