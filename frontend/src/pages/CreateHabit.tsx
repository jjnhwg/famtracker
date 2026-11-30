import { type FormEvent, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import type { Frequency } from "../api";
import { api } from "../api";
import { Card, ErrorBox, Page, Spinner, inputCls, primaryBtn } from "../components/Layout";
import { useFamily } from "../useFamily";

const GRACE = [
  { hours: 0, label: "No — the day ends at midnight" },
  { hours: 6, label: "Until 6 am the next morning" },
  { hours: 10, label: "Until 10 am the next morning" },
  { hours: 12, label: "Until noon the next day" },
];

export default function CreateHabit() {
  const { family, error, reload } = useFamily();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [form, setForm] = useState({
    title: "Walk 20 minutes",
    who: params.get("for") ?? "",
    frequency: "daily" as Frequency,
    times: 3,
    target: "20",
    start: "", // empty = today in the assignee's time zone
    grace: 10,
  });
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (error) return <Page title="New habit" back="/"><ErrorBox message={error} onRetry={reload} /></Page>;
  if (!family) return <Spinner />;

  const people = family.members.filter((m) => m.role !== "viewer");
  const who = form.who || String(people.find((p) => p.role === "member")?.id ?? people[0]?.id ?? "");
  const person = people.find((p) => String(p.id) === who);
  const start = form.start || todayIn(person?.timezone);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      const h = await api.createHabit(family!.id, {
        title: form.title,
        assigned_user_id: Number(who),
        frequency: form.frequency,
        times_per_week: form.frequency === "weekly" ? form.times : null,
        target_minutes: form.target ? Number(form.target) : null,
        start_date: start,
        grace_hours: form.grace,
      });
      navigate(`/habits/${h.id}`, { replace: true });
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : "Couldn't create");
    } finally {
      setBusy(false);
    }
  }

  const graceText = GRACE.find((g) => g.hours === form.grace)?.label.toLowerCase();

  return (
    <Page title="New habit" back="/">
      <form onSubmit={submit} className="space-y-5">
        <label className="block">
          <span className="text-lg font-medium">What</span>
          <input className={inputCls} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required maxLength={120} />
        </label>

        <label className="block">
          <span className="text-lg font-medium">Who</span>
          <select className={inputCls} value={who} onChange={(e) => setForm({ ...form, who: e.target.value })} required>
            {people.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
                {p.role === "owner" ? " (you)" : ""}
              </option>
            ))}
          </select>
        </label>

        <fieldset>
          <legend className="text-lg font-medium">How often</legend>
          <div className="mt-1 grid grid-cols-2 gap-2">
            {(["daily", "weekly"] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setForm({ ...form, frequency: f })}
                aria-pressed={form.frequency === f}
                className={`rounded-2xl p-3 text-lg font-semibold ring-2 ${form.frequency === f ? "bg-chip ring-ink" : "bg-white ring-line"}`}
              >
                {f === "daily" ? "Every day" : "Some days a week"}
              </button>
            ))}
          </div>
          {form.frequency === "weekly" && (
            <select className={`${inputCls} mt-2`} value={form.times} onChange={(e) => setForm({ ...form, times: Number(e.target.value) })}>
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <option key={n} value={n}>
                  {n}× a week
                </option>
              ))}
            </select>
          )}
        </fieldset>

        <label className="block">
          <span className="text-lg font-medium">Target minutes</span> <span className="text-base text-muted">(optional)</span>
          <input
            className={inputCls}
            type="number"
            inputMode="numeric"
            min={1}
            max={1440}
            value={form.target}
            onChange={(e) => setForm({ ...form, target: e.target.value })}
          />
        </label>

        <label className="block">
          <span className="text-lg font-medium">Starts</span>
          <input className={inputCls} type="date" value={start} onChange={(e) => setForm({ ...form, start: e.target.value })} required />
        </label>

        <label className="block">
          <span className="text-lg font-medium">Forgot to tap? Allow logging yesterday…</span>
          <select className={inputCls} value={form.grace} onChange={(e) => setForm({ ...form, grace: Number(e.target.value) })}>
            {GRACE.map((g) => (
              <option key={g.hours} value={g.hours}>
                {g.label}
              </option>
            ))}
          </select>
        </label>

        <Card className="bg-chip">
          <p className="text-lg">
            <b>{person?.name ?? "They"}</b> taps “I did it” {form.frequency === "daily" ? "every day" : `${form.times} days a week`}
            {form.target ? ` after doing “${form.title}” (${form.target} min)` : ` after doing “${form.title}”`}. Missed
            something?{" "}
            {form.grace ? `They can still log yesterday ${graceText}.` : "The day ends at midnight."}{" "}
            Times use {person?.timezone ?? "their"} time.
          </p>
        </Card>

        {err && <ErrorBox message={err} />}
        <button className={primaryBtn} disabled={busy || !who}>
          {busy ? "Creating…" : "Create habit"}
        </button>
      </form>
    </Page>
  );
}

/** YYYY-MM-DD for "now" in the given IANA time zone. */
function todayIn(tz?: string): string {
  try {
    return new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(new Date());
  } catch {
    return new Intl.DateTimeFormat("en-CA").format(new Date());
  }
}
