import type { ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import type { Family } from "../api";
import { api } from "../api";
import { Avatar } from "../components/Layout";

type Section = "today" | "calendar" | "invite" | null;

function TodayGlyph() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="8" />
      <path d="M8.5 12.5l2.5 2.5 4.5-5" />
    </svg>
  );
}
function CalendarGlyph() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="4" y="5" width="16" height="15" rx="2" />
      <path d="M4 10h16M9 3v4M15 3v4" />
    </svg>
  );
}
function PlusGlyph() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}

/** Where "Calendar" goes: the first active habit's month (yours first), else the group month. */
export function calendarHref(family: Family, base: string) {
  const active = family.habits.filter((h) => h.active);
  const first = active.find((h) => h.assigned_user_id === family.you.user_id) ?? active[0];
  return first ? `${base}/habits/${first.id}` : `${base}/month`;
}

function NavItem({ to, on, icon, children }: { to: string; on: boolean; icon: ReactNode; children: ReactNode }) {
  return (
    <Link
      to={to}
      aria-current={on ? "page" : undefined}
      className={`flex min-h-11 items-center gap-2.5 rounded-xl px-3 text-[15px] no-underline ${
        on ? "bg-ink font-semibold text-white" : "font-medium text-ink hover:bg-chip"
      }`}
    >
      {icon}
      {children}
    </Link>
  );
}

/**
 * Desktop frame from the "Desktop versions" artboards: a 220px side nav
 * (group name, sections, then whatever the page adds) beside the main column.
 */
export function DesktopShell({
  family,
  base,
  section,
  sidebar,
  children,
}: {
  family: Family;
  base: string;
  section: Section;
  sidebar?: ReactNode;
  children: ReactNode;
}) {
  const navigate = useNavigate();
  const owner = family.you.kind === "owner";

  async function signOut() {
    await api.logout();
    navigate("/login", { replace: true });
  }

  const quiet = "rounded-lg px-3 py-2 text-left text-sm text-muted hover:bg-chip hover:text-ink";

  return (
    <div className="min-h-dvh bg-paper">
      <div className="mx-auto flex max-w-[1280px]">
        <nav
          aria-label="Main"
          className="sticky top-0 flex h-dvh w-[220px] shrink-0 flex-col gap-7 overflow-y-auto border-r border-line px-6 py-8"
        >
          <div className="flex flex-col gap-1">
            <div className="text-xs font-semibold uppercase tracking-[0.08em] text-muted">Your group</div>
            <div className="font-display text-[22px] font-semibold leading-tight">{family.name}</div>
          </div>

          <div className="flex flex-col gap-1">
            <NavItem to={base || "/"} on={section === "today"} icon={<TodayGlyph />}>
              Today
            </NavItem>
            <NavItem to={calendarHref(family, base)} on={section === "calendar"} icon={<CalendarGlyph />}>
              Calendar
            </NavItem>
            {owner && (
              <NavItem to="/invite" on={section === "invite"} icon={<PlusGlyph />}>
                Invite someone
              </NavItem>
            )}
          </div>

          {sidebar}

          <div className="mt-auto flex flex-col gap-3">
            <div className="flex items-center gap-2.5 rounded-[14px] border border-line bg-white p-3">
              <Avatar name={family.you.name} size="sm" dark />
              <div className="min-w-0">
                <div className="truncate text-sm font-semibold">{family.you.name}</div>
                <div className="text-xs text-muted">{owner ? "Organizer" : family.you.kind === "viewer" ? "Following along" : "Member"}</div>
              </div>
            </div>
            <div className="flex flex-col">
              {owner && (
                <Link to="/family" className={quiet}>
                  People &amp; links
                </Link>
              )}
              <Link to={`${base}/feed`} className={quiet}>
                Feed
              </Link>
              {owner && (
                <button type="button" onClick={signOut} className={quiet}>
                  Sign out
                </button>
              )}
            </div>
          </div>
        </nav>

        <main className="flex min-w-0 flex-1 flex-col gap-7 px-10 pb-12 pt-9">{children}</main>
      </div>
    </div>
  );
}

/** The 40px page title used across the desktop artboards. */
export function DesktopTitle({ children }: { children: ReactNode }) {
  return <h1 className="font-display text-[40px] font-semibold leading-tight tracking-[-0.02em]">{children}</h1>;
}
