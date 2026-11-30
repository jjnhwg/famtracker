import { type FormEvent, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api, browserTimezone } from "../api";
import { BackIcon } from "../components/Icons";
import { ErrorBox, Screen, Spinner, inputCls, primaryBtn } from "../components/Layout";

const IDEAS = ["Hwang Family", "Roommates", "Gym crew"];

/**
 * Design B: "Name your group". Shown once you've signed in with no group yet;
 * creating it lands on the empty group (design C).
 */
export default function Setup() {
  const navigate = useNavigate();
  const [ready, setReady] = useState(false);
  const [you, setYou] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api
      .me()
      .then((me) => {
        if (me?.kind !== "owner") return navigate("/login", { replace: true });
        if (me.family_id != null) return navigate("/", { replace: true });
        setYou(me.name);
        setReady(true);
      })
      .catch(() => navigate("/login", { replace: true }));
  }, [navigate]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api.createFamily({ name: name.trim(), your_name: you.trim(), timezone: browserTimezone() });
      navigate("/", { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't create the group. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function back() {
    await api.logout().catch(() => undefined);
    navigate("/login", { replace: true });
  }

  if (!ready) return <Spinner />;
  const label = "text-sm font-semibold";

  return (
    <Screen>
      <header className="flex items-center px-3 pb-1 pt-5">
        <button type="button" onClick={back} aria-label="Back to sign in" className="flex h-11 w-11 items-center justify-center rounded-full active:bg-chip">
          <BackIcon />
        </button>
      </header>

      <form onSubmit={submit} className="flex flex-grow flex-col gap-6 px-5 pb-2 pt-2">
        <div>
          <h1 className="font-display text-[30px] font-semibold leading-[1.15] tracking-[-0.02em]">Start your group</h1>
          <p className="mt-2 text-[15px] leading-[1.45] text-muted">Two things, then you can invite people.</p>
        </div>

        <div className="flex flex-col gap-2">
          <label htmlFor="you" className={label}>
            What should they call you?
          </label>
          <input id="you" className={inputCls} value={you} onChange={(e) => setYou(e.target.value)} required maxLength={80} autoComplete="given-name" />
        </div>

        <div className="flex flex-col gap-2.5">
          <label htmlFor="group" className={label}>
            Group name
          </label>
          <input
            id="group"
            className={inputCls}
            placeholder="e.g. Hwang Family"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            maxLength={80}
          />
          <div className="flex flex-wrap gap-2">
            {IDEAS.map((idea) => (
              <button
                key={idea}
                type="button"
                onClick={() => setName(idea)}
                aria-pressed={name === idea}
                className="min-h-10 rounded-full border border-field bg-white px-3.5 text-sm active:bg-chip"
              >
                {idea}
              </button>
            ))}
          </div>
        </div>

        <section className="flex flex-col gap-2.5 rounded-[18px] border border-line bg-white p-4">
          <div className="text-[13px] text-muted">What people will see when you invite them</div>
          <div className="flex items-center gap-3">
            <div
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-ink font-display text-lg font-semibold text-white"
              aria-hidden="true"
            >
              {(you.trim()[0] ?? "?").toUpperCase()}
            </div>
            <div className="min-w-0">
              <div className="text-sm text-muted">{you.trim() || "You"} invited you to</div>
              <div className="truncate font-display text-xl font-semibold">{name.trim() || "Your group"}</div>
            </div>
          </div>
        </section>

        {error && <ErrorBox message={error} />}

        <button className={`${primaryBtn} mt-auto h-14 text-[17px]`} disabled={busy || !you.trim() || !name.trim()}>
          {busy ? "Creating…" : "Create group"}
        </button>
      </form>
    </Screen>
  );
}

