import { type FormEvent, useState } from "react";
import { supabase } from "../supabase";
import { MailIcon } from "../components/Icons";
import { ErrorBox, Screen, inputCls, primaryBtn } from "../components/Layout";

/** Logo mark from the designs: three done days and today still open. */
export function DotsMark() {
  return (
    <div className="flex items-center gap-1.5" aria-hidden="true">
      <div className="h-3.5 w-3.5 rounded-full bg-ink" />
      <div className="h-3.5 w-3.5 rounded-full bg-ink" />
      <div className="h-3.5 w-3.5 rounded-full bg-ink" />
      <div className="h-3.5 w-3.5 rounded-full border-2 border-dashed border-ember" />
    </div>
  );
}

/**
 * Design A: "Sign in (you only)". Organizers get a one-time link by email (sent by Supabase), no password.
 * Members never need this; their private link is the login.
 */
export default function Login() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const sb = supabase();
      if (!sb) throw new Error("Sign-in isn't set up yet (missing Supabase settings).");
      const { error: err } = await sb.auth.signInWithOtp({
        email: email.trim(),
        options: { emailRedirectTo: `${window.location.origin}/signin/verify`, shouldCreateUser: true },
      });
      if (err) throw new Error(err.status === 429 ? "Too many sign-in emails. Wait a minute and try again." : err.message);
      setSent(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't send the link. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen className="gap-8 px-6 pt-16">
      <div className="flex flex-col gap-5">
        <DotsMark />
        <h1 className="font-display text-[34px] font-semibold leading-[1.1] tracking-[-0.02em]">Keep habits going, together.</h1>
        <p className="text-base leading-normal text-muted">
          Start a group for your family or friends. They join with a link, so only you need to sign in.
        </p>
      </div>

      {sent ? (
        <section className="flex flex-col items-center gap-3 rounded-[20px] border border-line bg-white p-6 text-center" aria-live="polite">
          <MailIcon />
          <h2 className="font-display text-[22px] font-semibold">Check your email</h2>
          <p className="text-[15px] leading-normal text-muted">
            We sent a link to <span className="font-semibold text-ink">{email.trim()}</span>. Tap it and you’re signed in. No
            password needed.
          </p>
          <button
            type="button"
            onClick={() => setSent(false)}
            className="min-h-11 px-3 text-sm text-muted underline"
          >
            Use a different email
          </button>
        </section>
      ) : (
        <form onSubmit={submit} className="flex flex-col gap-3.5">
          <div className="flex flex-col gap-2">
            <label htmlFor="email" className="text-sm font-semibold">
              Email
            </label>
            <input
              id="email"
              className={`${inputCls} h-[54px]`}
              type="email"
              placeholder="you@example.com"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>
          {error && <ErrorBox message={error} />}
          <button className={`${primaryBtn} h-[54px]`} disabled={busy}>
            {busy ? "Sending…" : "Email me a sign-in link"}
          </button>
        </form>
      )}

      <p className="mt-auto text-center text-[13px] leading-normal text-faint">Joining someone’s group? Just open the link they sent you.</p>
    </Screen>
  );
}
