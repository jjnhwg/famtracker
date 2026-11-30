import { THEMES, setTheme, useTheme } from "../theme";
import { CheckIcon } from "./Icons";

/** "Appearance" card from the design: one row per look, with its three colors. */
export function AppearancePicker() {
  const current = useTheme();
  return (
    <section className="flex flex-col gap-[18px] rounded-[20px] border border-line bg-surface p-[18px]">
      <div>
        <h2 className="font-display text-[22px] font-extrabold leading-tight">Appearance</h2>
        <p className="mt-1.5 text-[15px] leading-[1.45] text-muted">Pick a look. Everyone in the family can choose their own.</p>
      </div>
      <div role="radiogroup" aria-label="Color theme" className="flex flex-col gap-2.5">
        {THEMES.map((t) => {
          const on = current === t.id;
          return (
            <button
              key={t.id}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => setTheme(t.id)}
              className={`flex items-center gap-3.5 rounded-2xl border-2 bg-surface px-4 py-3.5 text-left active:bg-chip ${on ? "border-ink" : "border-line"}`}
            >
              <span className="flex shrink-0" aria-hidden="true">
                {t.swatches.map((c, i) => (
                  <span
                    key={c}
                    className={`h-[26px] w-[26px] rounded-full border-2 border-white ${i > 0 ? "-ml-2" : ""} ${i === 2 ? "shadow-[inset_0_0_0_1px_#D5DCDD]" : ""}`}
                    style={{ background: c }}
                  />
                ))}
              </span>
              <span className="flex-grow">
                <span className={`block text-base text-ink ${on ? "font-bold" : "font-semibold"}`}>{t.name}</span>
                <span className="block text-[13px] text-muted">{t.desc}</span>
              </span>
              {on && <CheckIcon size={20} className="shrink-0 text-ink" />}
            </button>
          );
        })}
      </div>
    </section>
  );
}
