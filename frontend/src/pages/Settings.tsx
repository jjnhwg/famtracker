import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import type { Groups } from "../api";
import { api, setMemberToken } from "../api";
import { AppearancePicker } from "../components/AppearancePicker";
import { BackIcon, ForwardIcon, SmileIcon, SparkIcon } from "../components/Icons";
import { Avatar, ErrorBox } from "../components/Layout";
import { Shell } from "../components/Shell";
import { paths, useSession } from "../session";
import { switchToGroup } from "./Account";

/** Your profile (who you are, which group), your groups (members), and app settings like Appearance. */
export default function Settings() {
  const session = useSession();
  const { me } = session;
  const p = paths(session);
  const navigate = useNavigate();
  const owner = me.role === "owner";
  const [groups, setGroups] = useState<Groups | null>(null);

  useEffect(() => {
    if (!owner) api.groups().then(setGroups, () => {});
  }, [owner]);

  async function signOut() {
    await api.logout();
    setMemberToken(null);
    navigate("/login", { replace: true });
  }

  return (
    <Shell active="settings">
      <header className="flex items-center gap-1 px-3 pb-1 pt-5 lg:hidden">
        <Link to={owner ? p.circle : p.checkin} aria-label="Back" className="flex h-11 w-11 items-center justify-center rounded-full active:bg-chip">
          <BackIcon />
        </Link>
        <span className="text-[15px] font-semibold">Settings</span>
      </header>

      <div className="flex flex-col gap-6 px-5 pb-6 pt-3 lg:max-w-[560px] lg:p-0">
        <h1 className="font-display text-[30px] font-semibold leading-[1.15] tracking-[-0.02em] lg:text-[36px]">Settings</h1>

        <section className="flex flex-col gap-2.5">
          <h2 className="text-sm font-semibold">Profile</h2>
          <div className="flex items-center gap-4 rounded-[20px] border border-line bg-surface p-[18px]">
            <Avatar name={me.name} face={me.face} size="xl" dark />
            <div className="min-w-0">
              <div className="truncate font-display text-[22px] font-semibold leading-tight">{me.name}</div>
              <div className="mt-1 text-[15px] text-muted">
                {owner ? "Organizer" : "Member"} · {me.familyName}
              </div>
            </div>
          </div>
          <Link
            to="/face"
            className="flex min-h-[52px] items-center gap-3 rounded-[14px] border border-line bg-surface px-4 text-[15px] font-semibold active:bg-chip"
          >
            <SmileIcon />
            <span className="flex-grow">{me.face ? "Change your face" : "Build your face"}</span>
            <ForwardIcon size={18} className="text-muted" />
          </Link>
          <Link
            to={p.habit}
            className="flex min-h-[52px] items-center gap-3 rounded-[14px] border border-line bg-surface px-4 text-[15px] font-semibold active:bg-chip"
          >
            <SparkIcon />
            <span className="flex-grow">My habit</span>
            <ForwardIcon size={18} className="text-muted" />
          </Link>
        </section>

        {groups && <GroupsSection groups={groups} />}

        <AppearancePicker />

        {(owner || groups?.hasAccount) && (
          <button
            type="button"
            onClick={signOut}
            className="flex h-[52px] items-center justify-center rounded-[14px] border border-field bg-surface text-[15px] font-semibold text-ink active:bg-chip"
          >
            Sign out
          </button>
        )}
      </div>
    </Shell>
  );
}

/** A member's groups: the one they're in now, and a Switch button for the rest. */
function GroupsSection({ groups }: { groups: Groups }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function switchTo(userId: string) {
    setBusy(userId);
    setError(null);
    try {
      await switchToGroup(userId);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't switch groups.");
      setBusy(null);
    }
  }

  return (
    <section className="flex flex-col gap-2.5">
      <h2 className="text-sm font-semibold">Your groups</h2>
      {groups.groups.map((g) => (
        <div key={g.userId} className="flex min-h-[60px] items-center gap-3 rounded-[14px] border border-line bg-surface px-4 py-2.5">
          <div className="min-w-0 flex-grow">
            <div className="truncate font-semibold">{g.familyName}</div>
            <div className="truncate text-sm text-muted">as {g.name}</div>
          </div>
          {g.active ? (
            <span className="shrink-0 rounded-full bg-chip px-3 py-1 text-[13px] font-semibold">Current</span>
          ) : (
            <button
              type="button"
              onClick={() => switchTo(g.userId)}
              disabled={busy !== null}
              className="h-10 shrink-0 rounded-[10px] border border-field px-4 text-sm font-semibold active:bg-chip disabled:opacity-50"
            >
              {busy === g.userId ? "Switching…" : "Switch"}
            </button>
          )}
        </div>
      ))}
      {error && <ErrorBox message={error} />}
      {groups.hasAccount ? (
        <p className="text-[13px] text-muted">Signed in as {groups.email}. Log in on any phone to see these groups.</p>
      ) : (
        <Link to="/account" className="text-[15px] font-semibold underline">
          {groups.groups.length > 1 ? "Make an account to see these on any phone" : "In more than one group? Make an account"}
        </Link>
      )}
    </section>
  );
}
