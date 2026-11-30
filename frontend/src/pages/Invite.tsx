import { type FormEvent, useState } from "react";
import { Link } from "react-router-dom";
import type { Family, Frequency } from "../api";
import { api } from "../api";
import { BackIcon, ChatIcon, CheckIcon } from "../components/Icons";
import { ErrorBox, Page, Screen, Spinner, inputCls, primaryBtn, secondaryBtn } from "../components/Layout";
import { DesktopInvite } from "../desktop/InviteView";
import { useFamily } from "../useFamily";
import { useIsDesktop } from "../useIsDesktop";

export const HABITS = [
  { label: "Walk 20 min", title: "Walk 20 minutes", target: 20 },
  { label: "Drink water", title: "Drink 8 glasses of water", target: null },
  { label: "Read 10 pages", title: "Read 10 pages", target: null },
  { label: "Stretch", title: "Stretch 10 minutes", target: 10 },
] as const;
export const OWN = HABITS.length; // index of "+ Your own"

// The backend has "every day" and "N times a week" (any days, Sun–Sat).
export const FREQS: { label: string; frequency: Frequency; times: number | null }[] = [
  { label: "Every day", frequency: "daily", times: null },
  { label: "5× a week", frequency: "weekly", times: 5 },
  { label: "3× a week", frequency: "weekly", times: 3 },
];

export function inviteText(name: string, link: string) {
  return `Hi ${name}! This is your private link for our family habit tracker. Tap it and press "Yes, I did it" each day. Nothing to install, no password. ${link}`;
}

/** Everything the invite form does, shared by the phone and desktop layouts. */
export function useInviteForm(family: Family | null) {
  const [name, setName] = useState("");
  const [habit, setHabit] = useState(0);
  const [own, setOwn] = useState("");
  const [freq, setFreq] = useState(0);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [memberId, setMemberId] = useState<number | null>(null); // kept so a failed habit step can retry alone
  const [link, setLink] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const preset = habit === OWN ? null : HABITS[habit];
  const title = preset ? preset.title : own.trim();

  async function create(e: FormEvent) {
    e.preventDefault();
    if (!family) return;
    setBusy(true);
    setErr(null);
    try {
      let id = memberId;
      let url = link;
      if (id == null) {
        const r = await api.addMember(family.id, { name: name.trim(), role: "member" });
        id = r.member.id;
        url = r.link;
        setMemberId(id);
      }
      const f = FREQS[freq];
      await api.createHabit(family.id, {
        title,
        assigned_user_id: id,
        frequency: f.frequency,
        times_per_week: f.times,
        target_minutes: preset?.target ?? null,
        grace_hours: 10, // forgot to tap? they can still log yesterday until 10 am
      });
      setLink(url);
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : "Couldn't create the link. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function copy() {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
    } catch {
      window.prompt("Copy this link:", link);
    }
    setCopied(true);
  }

  return {
    name, setName, habit, setHabit, own, setOwn, freq, setFreq,
    busy, err, memberId, link, copied, title, create, copy,
    created: link != null,
  };
}

export type InviteForm = ReturnType<typeof useInviteForm>;

/** Design: "2 · Invite with a link". Adds the person and their habit, then hands you their link. */
export default function Invite() {
  const { family, error, reload } = useFamily();
  const form = useInviteForm(family);
  const desktop = useIsDesktop();

  if (error) return <Page title="Invite someone" back="/"><ErrorBox message={error} onRetry={reload} /></Page>;
  if (!family) return <Spinner />;
  if (desktop) return <DesktopInvite family={family} form={form} />;
  return <MobileInvite form={form} />;
}

function MobileInvite({ form }: { form: InviteForm }) {
  const { name, setName, habit, setHabit, own, setOwn, freq, setFreq, busy, err, memberId, link, copied, title, create, copy } = form;
  const created = link != null;
  const chip = (on: boolean) =>
    `min-h-11 rounded-full border px-4 text-[15px] font-medium ${
      on ? "border-ink bg-ink text-white" : "border-field bg-white text-ink active:bg-chip"
    } disabled:opacity-60`;
  const seg = (on: boolean) =>
    `min-h-11 rounded-[10px] text-sm ${on ? "bg-white font-semibold text-ink shadow-[0_1px_2px_rgba(0,0,0,0.08)]" : "font-medium text-[#4A463F]"}`;

  return (
    <Screen>
      <header className="flex items-center gap-1 px-3 pb-1 pt-5">
        <Link to="/" aria-label="Back to your circle" className="flex h-11 w-11 items-center justify-center rounded-full active:bg-chip">
          <BackIcon />
        </Link>
        <span className="text-[15px] font-semibold">Invite someone</span>
      </header>

      <form onSubmit={create} className="flex flex-grow flex-col gap-6 px-5 pb-2 pt-3">
        <div>
          <h1 className="font-display text-[28px] font-semibold leading-[1.15] tracking-[-0.02em]">
            Two questions,
            <br />
            then send a link.
          </h1>
          <p className="mt-2 text-[15px] leading-[1.45] text-muted">They don’t download anything or make an account.</p>
        </div>

        <div className="flex flex-col gap-2">
          <label htmlFor="who" className="text-sm font-semibold">
            Who’s it for?
          </label>
          <input
            id="who"
            className={inputCls}
            placeholder="e.g. Mom"
            value={name}
            onChange={(e) => setName(e.target.value)}
            disabled={memberId != null}
            required
            maxLength={60}
            autoComplete="off"
          />
        </div>

        <fieldset className="flex flex-col gap-2.5" disabled={created}>
          <legend className="mb-2.5 text-sm font-semibold">What habit?</legend>
          <div className="flex flex-wrap gap-2">
            {HABITS.map((h, i) => (
              <button key={h.label} type="button" onClick={() => setHabit(i)} aria-pressed={habit === i} className={chip(habit === i)}>
                {h.label}
              </button>
            ))}
            <button type="button" onClick={() => setHabit(OWN)} aria-pressed={habit === OWN} className={chip(habit === OWN)}>
              + Your own
            </button>
          </div>
          {habit === OWN && (
            <>
              <label htmlFor="own" className="sr-only">
                Your own habit
              </label>
              <input
                id="own"
                className={inputCls}
                placeholder="e.g. Practice piano 15 minutes"
                value={own}
                onChange={(e) => setOwn(e.target.value)}
                required
                maxLength={120}
                autoFocus
              />
            </>
          )}
        </fieldset>

        <fieldset className="flex flex-col gap-2.5" disabled={created}>
          <legend className="mb-2.5 text-sm font-semibold">How often?</legend>
          <div className="grid grid-cols-3 gap-1 rounded-[14px] bg-well p-1">
            {FREQS.map((f, i) => (
              <button key={f.label} type="button" onClick={() => setFreq(i)} aria-pressed={freq === i} className={seg(freq === i)}>
                {f.label}
              </button>
            ))}
          </div>
        </fieldset>

        {err && <ErrorBox message={err} />}

        <section className="mt-auto flex flex-col gap-3 rounded-[18px] border border-line bg-white p-4" aria-live="polite">
          <div className="text-[13px] text-muted">{created ? `${name.trim()}’s personal link` : "Their personal link"}</div>
          {created ? (
            <>
              <div className="break-all font-display text-[17px] font-semibold">{link}</div>
              <div className="grid grid-cols-2 gap-2">
                <button type="button" onClick={copy} className={secondaryBtn}>
                  {copied ? (
                    <>
                      Copied <CheckIcon size={16} />
                    </>
                  ) : (
                    "Copy link"
                  )}
                </button>
                <a href={`sms:?&body=${encodeURIComponent(inviteText(name.trim(), link!))}`} className={primaryBtn}>
                  <ChatIcon />
                  Text it
                </a>
              </div>
              <Link to="/" className="py-2 text-center text-[15px] font-semibold underline">
                Done
              </Link>
            </>
          ) : (
            <>
              <p className="text-[15px] text-muted">Made once you tap below. Then copy it or text it to them.</p>
              <button className={primaryBtn} disabled={busy || !name.trim() || !title}>
                {busy ? "Making link…" : "Make their link"}
              </button>
            </>
          )}
        </section>
      </form>
    </Screen>
  );
}
