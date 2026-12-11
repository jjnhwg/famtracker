import { type FormEvent, useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import type { Family, HabitKey, Member, MemberSummary } from "../api";
import { HABITS, TARGETS, YES_NO, api, browserTimezone, habitLabel, habitsOf, isPreset, normalizeHabitName } from "../api";
import { HabitIcon } from "../components/Habit";
import { BackIcon, ChatIcon } from "../components/Icons";
import { Avatar, ErrorBox, Spinner, inputCls, primaryBtn, secondaryBtn } from "../components/Layout";
import { Shell } from "../components/Shell";
import { paths, useSession } from "../session";
import { useSummary } from "../useSummary";

// Preset picks from the design ("Walk 20 min", "Drink water", "Read 10 pages").
const PRESETS: { key: HabitKey | null; target: number; label: string }[] = [
  { key: "walk", target: 20, label: "Walk 20 min" },
  { key: "water", target: 8, label: "Drink 8 glasses" },
  { key: "reading", target: 10, label: "Read 10 pages" },
  { key: null, target: 0, label: "They’ll pick" },
];

function timezones(): string[] {
  try {
    return (Intl as unknown as { supportedValuesOf(k: string): string[] }).supportedValuesOf("timeZone");
  } catch {
    return [browserTimezone()];
  }
}

function inviteText(name: string, link: string) {
  return `Hi ${name}! This is your private link for our family habit tracker. Tap it and check in each day. Nothing to install, no password. ${link}`;
}

/** Design 2 "Invite with a link": who + what habit, then a link to text them. Organizer only. */
export default function Invite() {
  const session = useSession();
  const { me } = session;
  const p = paths(session);
  const [family, setFamily] = useState<Family | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { summary, publish } = useSummary(me.familyId);
  const [created, setCreated] = useState<{ name: string; link: string } | null>(null);

  const loadFamily = useCallback(async () => {
    try {
      setFamily(await api.family(me.familyId));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't load.");
    }
  }, [me.familyId]);

  useEffect(() => {
    loadFamily();
  }, [loadFamily]);

  if (me.role !== "owner")
    return (
      <Shell active="invite">
        <div className="px-5 pt-10">
          <ErrorBox message="Only the group organizer can invite people." />
        </div>
      </Shell>
    );

  const owner = family?.members.find((m) => m.role === "owner");
  const people = family?.members.filter((m) => m.role !== "owner") ?? [];
  const byId = Object.fromEntries((summary?.members ?? []).map((m) => [m.userId, m]));

  return (
    <Shell active="invite">
      <header className="flex items-center gap-1 px-3 pb-1 pt-5 lg:hidden">
        <Link to={p.circle} aria-label="Back to everyone" className="flex h-11 w-11 items-center justify-center rounded-full active:bg-chip">
          <BackIcon />
        </Link>
        <span className="text-[15px] font-semibold">Invite someone</span>
      </header>

      <div className="flex flex-col gap-8 px-5 pb-6 pt-3 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start lg:gap-10 lg:p-0">
        <div className="flex flex-col gap-6">
          <div>
            <h1 className="font-display text-[30px] font-semibold leading-[1.15] tracking-[-0.02em] lg:text-[36px]">
              Two questions,
              <br />
              then send a link.
            </h1>
            <p className="mt-2 text-[15px] text-muted">They don’t download anything or make an account.</p>
          </div>

          {created ? (
            <LinkCard
              name={created.name}
              link={created.link}
              fresh
              onAnother={() => setCreated(null)}
            />
          ) : (
            <InviteForm
              familyId={me.familyId}
              defaultTz={owner?.timezone ?? browserTimezone()}
              publishGoal={(userId, key, target, unit) => publish(() => api.setGoal(key, target, userId, unit), userId)}
              onDone={async (name, link) => {
                setCreated({ name, link });
                await loadFamily();
              }}
            />
          )}
        </div>

        <section className="flex flex-col gap-3">
          <h2 className="text-sm font-semibold">Already in {me.familyName}</h2>
          {error && <ErrorBox message={error} onRetry={loadFamily} />}
          {!family && !error && <Spinner />}
          {family && people.length === 0 && <p className="text-[15px] text-muted">No one yet. Your first invite shows up here.</p>}
          {people.map((m) => (
            <PersonRow key={m.userId} m={m} s={byId[m.userId]} onChanged={loadFamily} />
          ))}
        </section>
      </div>
    </Shell>
  );
}

function InviteForm({
  familyId,
  defaultTz,
  publishGoal,
  onDone,
}: {
  familyId: string;
  defaultTz: string;
  publishGoal: (userId: string, key: HabitKey, target: number, unit?: string) => Promise<unknown>;
  onDone: (name: string, link: string) => void;
}) {
  const [name, setName] = useState("");
  const [preset, setPreset] = useState(0);
  const [ownName, setOwnName] = useState(""); // a habit the organizer writes for them
  const [writing, setWriting] = useState(false); // tapped "write your own": no preset chip is picked
  const [ownAmount, setOwnAmount] = useState<number | null>(null);
  const [tz, setTz] = useState(defaultTz);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Writing your own habit takes over from the preset chips, as soon as you tap into the box.
  const typed = normalizeHabitName(ownName);
  const ownMode = writing || !!typed;
  // A habit they write is yes/no (no unit); typing a built-in name keeps its usual unit.
  const ownUnitFinal = isPreset(typed) ? HABITS.find((h) => h.key === typed)!.unit : YES_NO;
  const ownYesNo = ownUnitFinal === YES_NO;
  const ownTargets = isPreset(typed) ? TARGETS[typed] : [];
  const ownTarget = ownYesNo ? 1 : (ownAmount ?? ownTargets[1]);
  const goal: { key: HabitKey; target: number; unit?: string } | null = typed
    ? { key: typed, target: ownTarget, unit: ownUnitFinal }
    : !ownMode && PRESETS[preset].key
      ? { key: PRESETS[preset].key!, target: PRESETS[preset].target }
      : null;
  const ownError = typed.length > 40 ? "Keep the name under 40 characters" : null;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (ownError) return;
    setBusy(true);
    setError(null);
    try {
      const r = await api.addMember(familyId, { name: name.trim(), timezone: tz });
      if (goal) {
        try {
          await publishGoal(r.userId, goal.key, goal.target, goal.unit);
        } catch {
          /* they can still pick it themselves */
        }
      }
      onDone(r.name, r.link);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't add them.");
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <label htmlFor="who" className="text-sm font-semibold">
          Who’s it for?
        </label>
        <input id="who" className={inputCls} placeholder="Mom" value={name} onChange={(e) => setName(e.target.value)} required maxLength={80} />
      </div>

      <fieldset className="flex flex-col">
        <legend className="mb-2 text-sm font-semibold">What habit?</legend>
        <div className="flex flex-wrap gap-2">
          {PRESETS.map((h, i) => {
            const on = !ownMode && i === preset;
            return (
              <button
                key={h.label}
                type="button"
                aria-pressed={on}
                onClick={() => {
                  setPreset(i);
                  setOwnName("");
                  setWriting(false);
                }}
                className={`flex min-h-11 items-center gap-1.5 rounded-full border px-4 text-[15px] ${on ? "border-done bg-done font-semibold text-on-done" : "border-field bg-surface font-medium"}`}
              >
                {h.key && <HabitIcon habit={h.key} size={16} />}
                {h.label}
              </button>
            );
          })}
        </div>
        <label htmlFor="own-habit" className="mt-4 text-sm font-semibold">
          Or write your own
        </label>
        <input
          id="own-habit"
          className={`${inputCls} mt-2 h-11 text-[15px]`}
          placeholder="e.g. Call Grandma"
          maxLength={60}
          value={ownName}
          onFocus={() => setWriting(true)}
          onChange={(e) => {
            setOwnName(e.target.value);
            setWriting(true);
            setOwnAmount(null);
          }}
        />

        {typed && !ownYesNo && (
          <div className="mt-3 flex flex-col gap-1.5">
            <span className="text-sm font-semibold">How much each day?</span>
            <div className="grid grid-cols-4 gap-2" role="group" aria-label="Daily amount">
              {ownTargets.map((n) => {
                const on = ownTarget === n;
                return (
                  <button
                    key={n}
                    type="button"
                    aria-pressed={on}
                    onClick={() => setOwnAmount(n)}
                    className={`flex min-h-[52px] flex-col items-center justify-center rounded-[14px] border-2 font-display text-lg font-semibold ${on ? "border-done bg-done text-on-done" : "border-line bg-surface active:bg-chip"}`}
                  >
                    {n}
                    <span className={`font-sans text-[11px] font-medium ${on ? "opacity-80" : "text-muted"}`}>{ownUnitFinal}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {ownError && <span className="mt-2 text-[13px] font-medium text-ember">{ownError}</span>}

        <p className="mt-2 text-[13px] text-muted">
          {goal
            ? `They’ll start with: ${habitLabel(goal).toLowerCase()} a day. They can change it any time.`
            : "They’ll choose a habit the first time they open the link."}
        </p>
      </fieldset>

      <details className="text-sm">
        <summary className="cursor-pointer py-1 text-muted">
          Their time zone: <span className="font-semibold text-ink">{tz}</span>
        </summary>
        <select className={`${inputCls} mt-2`} value={tz} onChange={(e) => setTz(e.target.value)} aria-label="Their time zone">
          {timezones().map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
      </details>

      {error && <ErrorBox message={error} />}
      <button className={primaryBtn} disabled={busy || !name.trim() || !!ownError}>
        {busy ? "Making their link…" : "Make their link"}
      </button>
    </form>
  );
}

function useCopy(text: string) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      window.prompt("Copy this link:", text);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }
  return { copied, copy };
}

function LinkCard({ name, link, fresh, onAnother }: { name: string; link: string; fresh?: boolean; onAnother: () => void }) {
  const { copied, copy } = useCopy(link);
  return (
    <section className="flex flex-col gap-3 rounded-[20px] border border-line bg-surface p-[18px]">
      <div className="text-sm font-semibold">{fresh ? `${name}’s personal link` : "Their personal link"}</div>
      <div className="break-all rounded-xl bg-paper p-3 font-mono text-sm">{link}</div>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={copy} className={secondaryBtn}>
          {copied ? "Copied ✓" : "Copy link"}
        </button>
        <a href={`sms:?&body=${encodeURIComponent(inviteText(name, link))}`} className={`${primaryBtn} h-[52px]`}>
          <ChatIcon />
          Text it
        </a>
      </div>
      <button type="button" onClick={onAnother} className="self-center rounded-lg px-3 py-2 text-sm font-semibold underline">
        Invite someone else
      </button>
    </section>
  );
}

function PersonRow({ m, s, onChanged }: { m: Member; s?: MemberSummary; onChanged: () => void }) {
  const link = m.link ?? "";
  const { copied, copy } = useCopy(link);
  const [busy, setBusy] = useState(false);
  const habits = s ? habitsOf(s) : [];

  async function reset() {
    if (!window.confirm(`Make a new link for ${m.name}? The old link stops working right away, so you'll need to text them the new one.`)) return;
    setBusy(true);
    try {
      await api.resetLink(m.userId);
      onChanged();
    } finally {
      setBusy(false);
    }
  }

  return (
    <article className="flex flex-col gap-3 rounded-[18px] border border-line bg-surface px-4 py-3.5">
      <div className="flex items-center gap-3">
        <Avatar name={m.name} face={m.face} />
        <div className="min-w-0 flex-grow">
          <div className="font-semibold">{m.name}</div>
          <div className="truncate text-sm text-muted">{habits.length ? habits.map(habitLabel).join(" · ") : "No habit yet"}</div>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <a href={`sms:?&body=${encodeURIComponent(inviteText(m.name, link))}`} className={`${secondaryBtn} h-10 flex-1 text-sm`}>
          <ChatIcon size={16} />
          Text link
        </a>
        <button type="button" onClick={copy} className={`${secondaryBtn} h-10 flex-1 text-sm`}>
          {copied ? "Copied ✓" : "Copy link"}
        </button>
        <button type="button" onClick={reset} disabled={busy} className="h-10 rounded-lg px-2 text-sm text-red-700 underline">
          Reset
        </button>
      </div>
    </article>
  );
}
