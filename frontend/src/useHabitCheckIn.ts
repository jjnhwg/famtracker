import { useState } from "react";
import type { Habit } from "./api";
import { api } from "./api";

/** The big button's behaviour: check in (today or yesterday), undo your own, log minutes. */
export function useHabitCheckIn(h: Habit, meId: number, owner: string, onChange: (h: Habit) => void) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const t = h.today;
  const done = t.status === "done";
  const canUndo = done && t.checkin_id != null && t.created_by === meId;
  const weekly = h.frequency === "weekly" && t.week_required != null;

  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  const checkIn = (date?: string) =>
    run(async () => {
      const r = await api.checkIn(h.id, date ? { date } : {});
      navigator.vibrate?.(60);
      if (!date) setMessage(r.message);
      onChange(r.habit);
    });

  const undo = () =>
    run(async () => {
      await api.deleteCheckIn(t.checkin_id!);
      setMessage(null);
      onChange(await api.habit(h.id));
    });

  const logMinutes = (m: number) => run(async () => onChange((await api.checkIn(h.id, { minutes: m })).habit));

  const streakMsg = weekly
    ? `${t.week_done} of ${t.week_required} this week.`
    : done
      ? (message ?? `Done today. ${owner} can see it.`)
      : "Check in today to keep it going.";

  return { busy, error, done, canUndo, checkIn, undo, logMinutes, streakMsg };
}
