import { useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";
import type { FaceSpec } from "../components/Face";
import { BACKGROUNDS, DEFAULT_FACE, EXTRAS, FaceSvg, GLASSES, HAIR, HAIR_COLORS, HATS, asFace } from "../components/Face";
import { BackIcon } from "../components/Icons";
import { Avatar, ErrorBox, primaryBtn } from "../components/Layout";
import { Shell } from "../components/Shell";
import { paths, useSession } from "../session";
import { useSummary } from "../useSummary";

type Tab = "hair" | "glasses" | "extra" | "hat" | "bg";

const TABS: { id: Tab; name: string }[] = [
  { id: "hair", name: "Hair" },
  { id: "glasses", name: "Glasses" },
  { id: "extra", name: "Face" },
  { id: "hat", name: "Hat" },
  { id: "bg", name: "Color" },
];

const OPTIONS: Partial<Record<Tab, { id: string; label: string }[]>> = { hair: HAIR, glasses: GLASSES, extra: EXTRAS, hat: HATS };

/** "Build your face" (design K): pick hair, glasses, a beard, a hat and a color; your family sees it as your avatar. */
export default function BuildFace() {
  const session = useSession();
  const { me, setMe } = session;
  const { summary } = useSummary(me.familyId);
  const [face, setFace] = useState<FaceSpec>(() => asFace(me.face) ?? DEFAULT_FACE);
  const [tab, setTab] = useState<Tab>("hair");
  const [state, setState] = useState<"idle" | "saving" | "saved">("idle");
  const [error, setError] = useState<string | null>(null);

  const change = (patch: Partial<FaceSpec>) => {
    setFace((f) => ({ ...f, ...patch }));
    setState("idle");
  };

  async function save() {
    setState("saving");
    setError(null);
    try {
      setMe(await api.setFace(face));
      setState("saved");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't save your face.");
      setState("idle");
    }
  }

  async function useInitial() {
    setError(null);
    try {
      setMe(await api.clearFace());
      setFace(DEFAULT_FACE);
      setState("idle");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't change it.");
    }
  }

  const options = OPTIONS[tab];
  const swatches =
    tab === "hair"
      ? { key: "hairColor" as const, label: "Hair color", list: HAIR_COLORS }
      : tab === "bg"
        ? { key: "bg" as const, label: "Background color", list: BACKGROUNDS }
        : null;
  const others = (summary?.members ?? []).filter((m) => m.userId !== me.userId).slice(0, 3);

  return (
    <Shell active="settings">
      <header className="flex items-center gap-1 px-3 pb-1 pt-5 lg:hidden">
        <Link to={paths(session).settings} aria-label="Back" className="flex h-11 w-11 items-center justify-center rounded-full active:bg-chip">
          <BackIcon />
        </Link>
        <span className="text-[15px] font-semibold">Build your face</span>
      </header>

      <div className="flex flex-col gap-[18px] px-5 pb-6 pt-2 lg:max-w-[560px] lg:p-0">
        <h1 className="hidden font-display text-[36px] font-semibold leading-[1.15] tracking-[-0.02em] lg:block">Build your face</h1>

        <section className="flex flex-col items-center gap-2">
          <FaceSvg face={face} size={120} label="Your face preview" />
          <div className="font-display text-[22px] font-extrabold">{me.name}</div>
        </section>

        <div role="tablist" aria-label="Face parts" className="grid grid-cols-5 gap-1 rounded-2xl bg-well p-1">
          {TABS.map((t) => {
            const on = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={on}
                onClick={() => setTab(t.id)}
                className={`min-h-11 rounded-xl text-sm ${on ? "bg-surface font-extrabold text-ink" : "font-semibold text-muted"}`}
              >
                {t.name}
              </button>
            );
          })}
        </div>

        <section className="flex flex-col gap-3.5" role="tabpanel" aria-label={TABS.find((t) => t.id === tab)!.name}>
          {options && (
            <div className="grid grid-cols-3 gap-2">
              {options.map((o) => {
                const key = tab as "hair" | "glasses" | "extra" | "hat";
                const on = face[key] === o.id;
                return (
                  <button
                    key={o.id}
                    type="button"
                    aria-pressed={on}
                    onClick={() => change({ [key]: o.id })}
                    className={`flex h-[84px] flex-col items-center justify-center gap-1 rounded-2xl bg-surface ${
                      on ? "border-2 border-ink text-ink" : "border border-line text-muted"
                    }`}
                  >
                    <FaceSvg face={{ ...face, [key]: o.id }} size={48} />
                    <span className={`text-[13px] ${on ? "font-extrabold" : "font-semibold"}`}>{o.label}</span>
                  </button>
                );
              })}
            </div>
          )}

          {swatches && (
            <div className="flex flex-col gap-2.5">
              <span className="text-sm font-extrabold">{swatches.label}</span>
              <div className="flex flex-wrap gap-2">
                {swatches.list.map((c) => {
                  const on = face[swatches.key] === c.id;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      aria-label={c.label}
                      aria-pressed={on}
                      onClick={() => change({ [swatches.key]: c.id })}
                      className={`h-[38px] w-[38px] rounded-full border-[3px] border-white ${on ? "shadow-[0_0_0_2px_rgb(var(--ink))]" : ""}`}
                      style={{ background: c.hex }}
                    />
                  );
                })}
              </div>
            </div>
          )}
        </section>

        {others.length > 0 && (
          <section className="flex flex-col gap-2">
            <h2 className="text-[13px] font-bold text-muted">Next to your family</h2>
            <ul className="flex justify-around rounded-3xl border border-line bg-surface px-4 py-3">
              <li className="flex w-[60px] flex-col items-center gap-1">
                <FaceSvg face={face} size={48} />
                <span className="text-[13px] font-bold">You</span>
              </li>
              {others.map((m) => (
                <li key={m.userId} className="flex w-[60px] flex-col items-center gap-1">
                  <div className="flex h-12 w-12 items-center justify-center">
                    <Avatar name={m.name} face={m.face} size="md" />
                  </div>
                  <span className="max-w-full truncate text-[13px] font-bold">{m.name}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {error && <ErrorBox message={error} />}

        <button type="button" onClick={save} disabled={state === "saving"} className={`${primaryBtn} h-[54px] text-[17px] font-extrabold`}>
          {state === "saved" ? "Saved ✓" : state === "saving" ? "Saving…" : "Save my face"}
        </button>
        {me.face && (
          <button type="button" onClick={useInitial} className="-mt-2 min-h-11 text-[15px] font-semibold text-muted underline">
            Use my initial instead
          </button>
        )}
      </div>
    </Shell>
  );
}
