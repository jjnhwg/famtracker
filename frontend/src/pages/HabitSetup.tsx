import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import type { HabitKey, PresetKey } from "../api";
import { CUSTOM_UNITS, HABITS, TARGETS, amountText, api, customTargets, habitLabel, habitsOf, isPreset } from "../api";
import { AppearancePicker } from "../components/AppearancePicker";
import { HabitIcon } from "../components/Habit";
import { BackIcon, CheckIcon, FlameIcon, PlusIcon } from "../components/Icons";
import { Avatar, ErrorBox, Spinner, inputCls, primaryBtn } from "../components/Layout";
import { Shell } from "../components/Shell";
import { paths, useSession } from "../session";
import { useSummary } from "../useSummary";

const BLURB: Record<PresetKey, string> = {
  walk: "Minutes on your feet",
  reading: "Pages of anything",
  water: "Glasses through the day",
};

/** Same cleanup the API does, so "  Walk " is the built-in walk and the preview matches what's saved. */
function normalizeName(raw: string): string {
  const v = raw.split(/\s+/).filter(Boolean).join(" ");
  return isPreset(v.toLowerCase()) ? v.toLowerCase() : v;
}

/**
 * Pick (or change) a daily habit: what, and how much each day. Saved as a GOAL_CHANGED event.
 * Besides the three built-ins, you can make your own: a name ("Stretch") and a unit ("minutes").
 */
export default function HabitSetup() {
  const session = useSession();
  const { me } = session;
  const p = paths(session);
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { summary, error, load, publish } = useSummary(me.familyId);
  const [habit, setHabit] = useState<HabitKey | null>(null);
  const [target, setTarget] = useState<number | null>(null);
  const [custom, setCustom] = useState("");
  const [creating, setCreating] = useState(false); // making a new habit of your own
  const [newName, setNewName] = useState("");
  const [newUnit, setNewUnit] = useState("minutes");
  const [busy, setBusy] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  if (!summary) {
    return <Shell active="habit">{error ? <div className="px-5 pt-10"><ErrorBox message={error} onRetry={load} /></div> : <Spinner />}</Shell>;
  }

  const forId = me.role === "owner" ? params.get("for") : null;
  const subject = summary.members.find((m) => m.userId === forId) ?? summary.members.find((m) => m.userId === me.userId)!;
  const mine = subject.userId === me.userId;
  const current = habitsOf(subject);
  const typedName = normalizeName(newName);
  const key: HabitKey = creating ? typedName : (habit ?? current[0]?.key ?? "walk");
  const existing = current.find((h) => h.key === key);
  const unitClean = newUnit.trim().toLowerCase();
  const unit = isPreset(key) ? HABITS.find((h) => h.key === key)!.unit : creating && !existing ? unitClean : (existing?.unit ?? "times");
  const targets = isPreset(key) ? TARGETS[key] : customTargets(unit);
  const customN = parseInt(custom, 10);
  const amount = custom ? (customN > 0 && customN <= 1440 ? customN : null) : (target ?? existing?.target ?? targets[1]);
  const nameError = creating && typedName.length > 40 ? "Keep the name under 40 characters" : null;
  const unitError = creating && !isPreset(key) && !existing && (!unitClean || unitClean.length > 20) ? "Pick a unit, like minutes or times" : null;
  const ready = !!amount && !!key && !nameError && !unitError;
  const back = forId ? `${p.checkin}?for=${forId}` : p.checkin;
  const customHabits = current.filter((h) => !isPreset(h.key));

  function pick(k: HabitKey) {
    setCreating(false);
    setHabit(k);
    setTarget(null);
    setCustom("");
  }

  async function save() {
    if (!ready || !amount) return;
    setBusy(true);
    setSaveError(null);
    try {
      await publish(() => api.setGoal(key, amount, mine ? undefined : subject.userId, unit), subject.userId);
      navigate(back);
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : "Couldn't save it. Please try again.");
      setBusy(false);
    }
  }

  return (
    <Shell active={mine ? "habit" : "circle"}>
      <header className="flex items-center gap-1 px-3 pb-1 pt-5 lg:hidden">
        <Link to={back} aria-label="Back" className="flex h-11 w-11 items-center justify-center rounded-full active:bg-chip">
          <BackIcon />
        </Link>
        <span className="text-[15px] font-semibold">{mine ? "My habit" : `${subject.name}’s habit`}</span>
      </header>

      <div className="flex flex-col gap-6 px-5 pb-4 pt-3 lg:grid lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start lg:gap-8 lg:p-0">
        <div className="flex flex-col gap-6">
          <div>
            <h1 className="font-display text-[30px] font-semibold leading-[1.15] tracking-[-0.02em] lg:text-[36px]">
              {mine ? "What will you do every day?" : `What will ${subject.name} do every day?`}
            </h1>
            <p className="mt-2 text-[15px] text-muted">Pick one small thing. Your family sees it next to {mine ? "your" : "their"} streak.</p>
          </div>

          <fieldset className="flex flex-col gap-2.5">
            <legend className="mb-2.5 text-sm font-semibold">The habit</legend>
            {[...HABITS.map((h) => ({ key: h.key as HabitKey, label: h.label, blurb: BLURB[h.key] })),
              ...customHabits.map((h) => ({ key: h.key, label: h.key, blurb: "Your own habit" }))].map((h) => {
              const on = !creating && h.key === key;
              const has = current.find((c) => c.key === h.key);
              return (
                <button
                  key={h.key}
                  type="button"
                  aria-pressed={on}
                  onClick={() => pick(h.key)}
                  className={`flex items-center gap-3.5 rounded-2xl border-2 bg-surface px-4 py-3.5 text-left active:bg-chip ${on ? "border-done" : "border-line"}`}
                >
                  <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${on ? "bg-done text-on-done" : "bg-chip text-ink"}`}>
                    <HabitIcon habit={h.key} size={22} />
                  </span>
                  <span className="flex-grow">
                    <span className={`block text-base ${on ? "font-bold" : "font-semibold"}`}>{h.label}</span>
                    <span className="block text-[13px] text-muted">{has ? `Now: ${habitLabel(has).toLowerCase()} a day` : h.blurb}</span>
                  </span>
                  {on && <CheckIcon size={20} className="shrink-0" />}
                </button>
              );
            })}

            <button
              type="button"
              aria-pressed={creating}
              onClick={() => {
                setCreating(true);
                setTarget(null);
                setCustom("");
              }}
              className={`flex items-center gap-3.5 rounded-2xl border-2 px-4 py-3.5 text-left active:bg-chip ${creating ? "border-done bg-surface" : "border-dashed border-field"}`}
            >
              <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${creating ? "bg-done text-on-done" : "bg-chip text-ink"}`}>
                <PlusIcon size={22} />
              </span>
              <span className="flex-grow">
                <span className={`block text-base ${creating ? "font-bold" : "font-semibold"}`}>Create your own</span>
                <span className="block text-[13px] text-muted">Stretch, meditate, practice piano…</span>
              </span>
              {creating && <CheckIcon size={20} className="shrink-0" />}
            </button>

            {creating && (
              <div className="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-4">
                <label className="flex flex-col gap-1.5">
                  <span className="text-sm font-semibold">What’s the habit?</span>
                  <input
                    className={`${inputCls} h-11 text-[15px]`}
                    placeholder="e.g. Stretch"
                    maxLength={60}
                    autoFocus
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                  />
                  <span className="text-[12px] text-muted">Start with a verb, so it reads “Did you stretch 10 minutes today?”</span>
                  {nameError && <span className="text-[13px] font-medium text-ember">{nameError}</span>}
                </label>
                {!isPreset(key) && !existing && (
                  <div className="flex flex-col gap-1.5">
                    <span className="text-sm font-semibold">Counted in</span>
                    <div className="flex flex-wrap gap-2" role="group" aria-label="Unit">
                      {CUSTOM_UNITS.map((u) => {
                        const on = unitClean === u;
                        return (
                          <button
                            key={u}
                            type="button"
                            aria-pressed={on}
                            onClick={() => {
                              setNewUnit(u);
                              setTarget(null);
                            }}
                            className={`min-h-10 rounded-full border px-4 text-[14px] ${on ? "border-done bg-done font-semibold text-on-done" : "border-field bg-surface font-medium"}`}
                          >
                            {u}
                          </button>
                        );
                      })}
                    </div>
                    <input
                      className={`${inputCls} h-11 text-[15px]`}
                      placeholder="Or your own unit (e.g. laps)"
                      maxLength={20}
                      value={CUSTOM_UNITS.includes(unitClean) ? "" : newUnit}
                      onChange={(e) => {
                        setNewUnit(e.target.value);
                        setTarget(null);
                      }}
                      aria-label="Custom unit"
                    />
                    {unitError && <span className="text-[13px] font-medium text-ember">{unitError}</span>}
                  </div>
                )}
                {existing && <p className="text-[13px] text-muted">{mine ? "You already have" : `${subject.name} already has`} this one, so saving changes its daily amount.</p>}
              </div>
            )}
          </fieldset>

          <fieldset className="flex flex-col gap-2.5">
            <legend className="mb-2.5 text-sm font-semibold">How much each day?</legend>
            <div className="grid grid-cols-4 gap-2">
              {targets.map((n) => {
                const on = !custom && amount === n;
                return (
                  <button
                    key={n}
                    type="button"
                    aria-pressed={on}
                    onClick={() => {
                      setTarget(n);
                      setCustom("");
                    }}
                    className={`flex min-h-[56px] flex-col items-center justify-center rounded-[14px] border-2 font-display text-xl font-semibold ${on ? "border-done bg-done text-on-done" : "border-line bg-surface active:bg-chip"}`}
                  >
                    {n}
                    <span className={`font-sans text-[11px] font-medium ${on ? "opacity-80" : "text-muted"}`}>{unit}</span>
                  </button>
                );
              })}
            </div>
            <input
              className={`${inputCls} h-11 text-[15px]`}
              inputMode="numeric"
              pattern="[0-9]*"
              placeholder={`Or type your own (${unit})`}
              value={custom}
              onChange={(e) => setCustom(e.target.value.replace(/\D/g, ""))}
              aria-label={`Daily amount in ${unit}`}
            />
          </fieldset>
        </div>

        <aside className="flex flex-col gap-4">
          <section className="flex flex-col gap-2.5">
            <h2 className="text-sm font-semibold">How your family sees {mine ? "you" : subject.name}</h2>
            <div className="flex items-center gap-3 rounded-[18px] border border-line bg-surface px-4 py-3.5">
              <Avatar name={subject.name} dark={mine} />
              <div className="min-w-0 flex-grow">
                <div className="font-semibold">{subject.name}</div>
                <div className="truncate text-sm text-muted">{amount && key ? habitLabel({ key, target: amount, unit }) : "…"}</div>
              </div>
              <div className="flex items-center gap-1 text-ember">
                <FlameIcon />
                <span className="font-display text-xl font-bold">{subject.streak.current}</span>
              </div>
            </div>
          </section>

          {saveError && <ErrorBox message={saveError} />}
          <button type="button" onClick={save} disabled={busy || !ready} className={primaryBtn}>
            {busy ? "Saving…" : existing ? `Change to ${amount ? amountText(key, amount, unit) : "…"} a day` : "Save habit"}
          </button>
          {current.length > 0 && !existing && (
            <p className="text-center text-[13px] text-muted">This adds a second habit. {mine ? "You" : subject.name} can check in to either one.</p>
          )}

          {mine && (
            <div className="mt-4">
              <AppearancePicker />
            </div>
          )}
        </aside>
      </div>
    </Shell>
  );
}
