import { useCallback, useEffect, useRef, useState } from "react";
import type { Me, Published, Summary } from "./api";
import { api } from "./api";

/**
 * The family summary (streaks, today, goals), refreshed when the tab comes
 * back and every 30s so you see others check in.
 *
 * Writes go to Kafka and the API answers 202 right away; the consumer services
 * save them a moment later. `publish` re-reads a few times until that person's
 * numbers move (eventual consistency), then resolves.
 */
export function useSummary(familyId: string) {
  const [summary, setSummary] = useState<Summary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const latest = useRef<Summary | null>(null);
  const timers = useRef<number[]>([]);

  const load = useCallback(async () => {
    try {
      const s = await api.summary(familyId);
      latest.current = s;
      setSummary(s);
      setError(null);
      return s;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't load.");
      return null;
    }
  }, [familyId]);

  useEffect(() => {
    load();
    const onVisible = () => document.visibilityState === "visible" && load();
    document.addEventListener("visibilitychange", onVisible);
    const every = window.setInterval(() => document.visibilityState === "visible" && load(), 30_000);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      clearInterval(every);
      timers.current.forEach(clearTimeout);
    };
  }, [load]);

  const publish = useCallback(
    async (send: () => Promise<Published>, userId: string): Promise<{ p: Published; synced: boolean }> => {
      const snap = () => JSON.stringify(latest.current?.members.find((m) => m.userId === userId));
      const before = snap();
      const p = await send();
      navigator.vibrate?.(60);
      timers.current.forEach(clearTimeout);
      return new Promise((resolve) => {
        const waits = [400, 1200, 2500, 5000];
        timers.current = waits.map((ms, i) =>
          window.setTimeout(async () => {
            await load();
            const synced = snap() !== before;
            if (synced || i === waits.length - 1) {
              timers.current.forEach(clearTimeout);
              resolve({ p, synced });
            }
          }, ms),
        );
      });
    },
    [load],
  );

  return { summary, error, load, publish };
}

/** Organizer only: each member's private link, for "Send a nudge" and the invite page. */
export function useLinks(me: Me) {
  const [links, setLinks] = useState<Record<string, string>>({});
  const load = useCallback(async () => {
    if (me.role !== "owner") return;
    try {
      const f = await api.family(me.familyId);
      setLinks(Object.fromEntries(f.members.filter((m) => m.link).map((m) => [m.userId, m.link!])));
    } catch {
      /* nudges just won't show */
    }
  }, [me.role, me.familyId]);
  useEffect(() => {
    load();
  }, [load]);
  return { links, reload: load };
}
