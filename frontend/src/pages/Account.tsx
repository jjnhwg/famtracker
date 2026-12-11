import { type FormEvent, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import type { Group, Groups } from "../api";
import { api, setMemberToken } from "../api";
import { BackIcon } from "../components/Icons";
import { ErrorBox, Spinner, inputCls, primaryBtn } from "../components/Layout";
import { Shell } from "../components/Shell";
import { paths, useSession } from "../session";

/** Act as your profile in another group, then start fresh there. */
export async function switchToGroup(userId: string) {
  const r = await api.switchGroup(userId);
  setMemberToken(r.token); // this tab follows too
  window.location.assign("/");
}

/**
 * A member in several groups makes an account (their key ring), so they can
 * switch groups on any phone. Shown right after opening a second group's link,
 * and from Settings.
 */
export function AccountForm({ groups, onDone, onSkip }: { groups: Group[]; onDone: () => void; onSkip?: () => void }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api.createAccount({ email: email.trim(), password });
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't make your account.");
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="font-display text-[30px] font-semibold leading-[1.15] tracking-[-0.02em]">
          {groups.length > 1 ? `You’re in ${groups.length} groups` : "Save your groups"}
        </h1>
        <p className="mt-2 text-[15px] text-muted">
          Make an account to switch between them on any phone. On this phone you’ll still get in without typing anything.
        </p>
      </div>

      <ul className="flex flex-col gap-2">
        {groups.map((g) => (
          <li key={g.userId} className="rounded-[14px] border border-line bg-surface px-4 py-3">
            <div className="font-semibold">{g.familyName}</div>
            <div className="text-sm text-muted">as {g.name}</div>
          </li>
        ))}
      </ul>

      <form onSubmit={submit} className="flex flex-col gap-3.5">
        <div className="flex flex-col gap-2">
          <label htmlFor="acct-email" className="text-sm font-semibold">
            Email
          </label>
          <input id="acct-email" className={inputCls} type="email" autoComplete="email" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </div>
        <div className="flex flex-col gap-2">
          <label htmlFor="acct-password" className="text-sm font-semibold">
            Password
          </label>
          <input
            id="acct-password"
            className={inputCls}
            type="password"
            autoComplete="new-password"
            minLength={8}
            placeholder="At least 8 characters"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </div>
        {error && <ErrorBox message={error} />}
        <button className={primaryBtn} disabled={busy}>
          {busy ? "One moment…" : "Create account"}
        </button>
        {onSkip && (
          <button type="button" onClick={onSkip} className="self-center rounded-lg px-3 py-2 text-[15px] font-semibold underline">
            Not now
          </button>
        )}
      </form>
    </div>
  );
}

/** /account: the same form, reached from Settings. */
export default function AccountPage() {
  const session = useSession();
  const p = paths(session);
  const navigate = useNavigate();
  const [groups, setGroups] = useState<Groups | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.groups().then(setGroups, (e) => setError(e instanceof Error ? e.message : "Couldn't load your groups."));
  }, []);

  return (
    <Shell active="settings">
      <header className="flex items-center gap-1 px-3 pb-1 pt-5 lg:hidden">
        <Link to={p.settings} aria-label="Back to settings" className="flex h-11 w-11 items-center justify-center rounded-full active:bg-chip">
          <BackIcon />
        </Link>
        <span className="text-[15px] font-semibold">Account</span>
      </header>
      <div className="px-5 pb-6 pt-3 lg:max-w-[560px] lg:p-0">
        {error && <ErrorBox message={error} />}
        {!groups && !error && <Spinner />}
        {groups?.hasAccount && <p className="text-[15px]">You’re signed in as {groups.email}.</p>}
        {groups && !groups.hasAccount && <AccountForm groups={groups.groups} onDone={() => navigate(p.settings, { replace: true })} />}
      </div>
    </Shell>
  );
}
