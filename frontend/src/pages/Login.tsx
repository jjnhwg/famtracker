import { type FormEvent, type ReactNode, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api, browserTimezone, setMemberToken } from "../api";
import { ErrorBox, Screen, inputCls, primaryBtn } from "../components/Layout";

/** Logo mark: three done days and today still open. */
export function DotsMark() {
  return (
    <div className="flex items-center gap-1.5" aria-hidden="true">
      <div className="h-3.5 w-3.5 rounded-full bg-done" />
      <div className="h-3.5 w-3.5 rounded-full bg-done" />
      <div className="h-3.5 w-3.5 rounded-full bg-done" />
      <div className="h-3.5 w-3.5 rounded-full border-2 border-dashed border-ember" />
    </div>
  );
}

/** Organizer sign up (creates the account and the family) or log in. Members only log in here if they made an account for their groups. */
export default function Login() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<"signup" | "login">("signup");
  const [name, setName] = useState("");
  const [familyName, setFamilyName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Already signed in? Skip the form. (Logging in here is as the organizer, so
  // this tab stops acting as any member whose link was opened in it.)
  useEffect(() => {
    setMemberToken(null);
    api.me().then((m) => m && navigate("/", { replace: true }), () => {});
  }, [navigate]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (mode === "signup") {
        await api.signup({ name: name.trim(), familyName: familyName.trim(), email: email.trim(), password, timezone: browserTimezone() });
      } else {
        await api.login({ email: email.trim(), password });
      }
      navigate("/", { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  const tab = (m: typeof mode, label: string) => (
    <button
      type="button"
      onClick={() => {
        setMode(m);
        setError(null);
      }}
      aria-pressed={mode === m}
      className={`h-10 flex-1 rounded-[10px] text-[15px] font-semibold ${mode === m ? "bg-surface shadow-sm" : "text-muted"}`}
    >
      {label}
    </button>
  );

  return (
    <Screen className="gap-8 px-6 pt-16">
      <div className="flex flex-col gap-5">
        <DotsMark />
        <h1 className="font-display text-[34px] font-semibold leading-[1.1] tracking-[-0.02em]">Keep habits going, together.</h1>
        <p className="text-base leading-normal text-muted">
          Start a group for your family. They join with a private link, so only you need an account.
        </p>
      </div>

      <form onSubmit={submit} className="flex flex-col gap-3.5">
        <div className="flex gap-1 rounded-xl bg-well p-1">
          {tab("signup", "Start a family")}
          {tab("login", "Log in")}
        </div>
        {mode === "signup" && (
          <>
            <Field id="name" label="Your name">
              <input id="name" className={inputCls} autoComplete="given-name" value={name} onChange={(e) => setName(e.target.value)} required maxLength={80} />
            </Field>
            <Field id="family" label="Family name">
              <input id="family" className={inputCls} placeholder="The Hwangs" value={familyName} onChange={(e) => setFamilyName(e.target.value)} required maxLength={80} />
            </Field>
          </>
        )}
        <Field id="email" label="Email">
          <input id="email" className={inputCls} type="email" placeholder="you@example.com" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </Field>
        <Field id="password" label="Password">
          <input
            id="password"
            className={inputCls}
            type="password"
            autoComplete={mode === "signup" ? "new-password" : "current-password"}
            minLength={mode === "signup" ? 8 : undefined}
            placeholder={mode === "signup" ? "At least 8 characters" : undefined}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </Field>
        {error && <ErrorBox message={error} />}
        <button className={`${primaryBtn} h-[54px]`} disabled={busy}>
          {busy ? "One moment…" : mode === "signup" ? "Create family" : "Log in"}
        </button>
      </form>

      <p className="mt-auto text-center text-[13px] leading-normal text-faint">
        Joining someone’s family? Just open the link they sent you.
        <br />
        Made an account for your groups? Use Log in above.
      </p>
    </Screen>
  );
}

function Field({ id, label, children }: { id: string; label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-sm font-semibold">
        {label}
      </label>
      {children}
    </div>
  );
}
