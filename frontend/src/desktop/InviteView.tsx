import { Link } from "react-router-dom";
import type { Family } from "../api";
import { CheckIcon, MailIcon } from "../components/Icons";
import { ErrorBox, initial, inputCls } from "../components/Layout";
import type { InviteForm } from "../pages/Invite";
import { FREQS, HABITS, OWN, inviteText } from "../pages/Invite";
import { DesktopShell, DesktopTitle } from "./Shell";

/** Desktop artboard "Invite": the two questions on the left, what they'll see on the right. */
export function DesktopInvite({ family, form }: { family: Family; form: InviteForm }) {
  const { name, setName, habit, setHabit, own, setOwn, freq, setFreq, busy, err, memberId, link, copied, title, create, copy, created } =
    form;
  const who = name.trim();

  const chip = (on: boolean) =>
    `min-h-11 rounded-full border px-4 text-[15px] font-medium ${
      on ? "border-ink bg-ink text-white" : "border-field bg-white text-ink hover:bg-chip"
    } disabled:opacity-60`;
  const seg = (on: boolean) =>
    `min-h-11 rounded-[10px] text-sm ${on ? "bg-white font-semibold text-ink shadow-[0_1px_2px_rgba(0,0,0,0.08)]" : "font-medium text-[#4A463F] hover:text-ink"}`;
  const btn = "flex h-[52px] items-center justify-center gap-2 rounded-[14px] px-5 text-[15px] font-semibold disabled:opacity-50";

  const mailto =
    link &&
    `mailto:?subject=${encodeURIComponent(`Your link for ${family.name}`)}&body=${encodeURIComponent(inviteText(who, link))}`;

  return (
    <DesktopShell family={family} base="" section="invite">
      <header>
        <DesktopTitle>Invite someone</DesktopTitle>
        <p className="mt-1.5 text-base text-muted">Two questions, then send a link. They don’t download anything or make an account.</p>
      </header>

      <div className="flex flex-wrap items-start gap-7">
        <form onSubmit={create} className="flex min-w-0 flex-[3_1_380px] flex-col gap-6 rounded-[20px] border border-line bg-white p-7">
          <div className="flex flex-col gap-2">
            <label htmlFor="who" className="text-sm font-semibold">
              Who’s it for?
            </label>
            <input
              id="who"
              className={`${inputCls} max-w-[420px]`}
              placeholder="e.g. Mom"
              value={name}
              onChange={(e) => setName(e.target.value)}
              disabled={memberId != null}
              required
              maxLength={60}
              autoComplete="off"
              autoFocus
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
                  className={`${inputCls} max-w-[420px]`}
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
            <div className="grid max-w-[420px] grid-cols-3 gap-1 rounded-[14px] bg-well p-1">
              {FREQS.map((f, i) => (
                <button key={f.label} type="button" onClick={() => setFreq(i)} aria-pressed={freq === i} className={seg(freq === i)}>
                  {f.label}
                </button>
              ))}
            </div>
          </fieldset>

          {err && <ErrorBox message={err} />}

          <div className="flex flex-col gap-3 border-t border-chip pt-5" aria-live="polite">
            <div className="text-[13px] text-muted">{created ? `${who}’s personal link` : "Their personal link"}</div>
            {created ? (
              <>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="min-h-[52px] flex-[1_1_240px] break-all rounded-[14px] bg-paper px-4 py-3.5 font-display text-base font-semibold">
                    {link}
                  </div>
                  <button type="button" onClick={copy} className={`${btn} border border-field bg-white text-ink hover:bg-chip`}>
                    {copied ? (
                      <>
                        Copied <CheckIcon size={16} />
                      </>
                    ) : (
                      "Copy link"
                    )}
                  </button>
                  <a href={mailto!} className={`${btn} bg-ink text-white hover:bg-black`}>
                    <MailIcon size={18} strokeWidth={2} />
                    Email it
                  </a>
                </div>
                <Link to="/" className="self-start py-1 text-[15px] font-semibold underline">
                  Done
                </Link>
              </>
            ) : (
              <div className="flex flex-wrap items-center gap-4">
                <button className={`${btn} bg-ink text-white hover:bg-black`} disabled={busy || !who || !title}>
                  {busy ? "Making link…" : "Make their link"}
                </button>
                <p className="text-[15px] text-muted">Made once you click. Then copy it or email it to them.</p>
              </div>
            )}
          </div>
        </form>

        <aside className="flex min-w-0 flex-[2_1_300px] flex-col gap-3" aria-label="Preview">
          <div className="text-[13px] font-semibold text-muted">What {who || "they"} will see</div>
          <div className="flex flex-col items-center gap-3.5 rounded-3xl border border-line bg-white px-6 py-8 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-ink font-display text-2xl font-semibold text-white" aria-hidden="true">
              {initial(family.you.name)}
            </div>
            <div className="text-[15px] text-muted">
              {family.you.name} invited you to <strong className="text-ink">{family.name}</strong>
            </div>
            <div className="w-full rounded-2xl border border-line p-4">
              <div className="text-xs font-semibold uppercase tracking-[0.06em] text-muted">Your habit</div>
              <div className="mt-1 font-display text-[22px] font-semibold">{title || "Your own habit"}</div>
              <div className="text-[15px] text-muted">{FREQS[freq].label.toLowerCase()}</div>
            </div>
            <div className="flex h-[52px] w-full items-center justify-center rounded-[14px] bg-ink text-[17px] font-semibold text-white" aria-hidden="true">
              I’m in
            </div>
          </div>
        </aside>
      </div>
    </DesktopShell>
  );
}
