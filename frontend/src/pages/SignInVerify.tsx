import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api, browserTimezone } from "../api";
import { Screen, Spinner, primaryBtn } from "../components/Layout";
import { supabase } from "../supabase";

/**
 * Where the emailed link lands. Supabase reads the session from the URL; we trade
 * its access token for our own session, then go home (or "Name your group" if new).
 */
export default function SignInVerify() {
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false); // StrictMode runs effects twice in dev

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    (async () => {
      // Supabase puts failures in the URL, e.g. #error_code=otp_expired&error_description=...
      const params = new URLSearchParams(window.location.hash.slice(1) || window.location.search.slice(1));
      if (params.get("error_code") || params.get("error")) {
        throw new Error(
          params.get("error_code") === "otp_expired"
            ? "This sign-in link has expired or was already used. Ask for a new one."
            : (params.get("error_description") ?? "Couldn't sign you in. Ask for a new link."),
        );
      }
      const sb = supabase();
      if (!sb) throw new Error("Sign-in isn't set up yet (missing Supabase settings).");
      const { data, error: err } = await sb.auth.getSession(); // waits for the link's session to be read
      if (err) throw err;
      if (!data.session) throw new Error("This sign-in link is incomplete or was already used. Ask for a new one.");
      const me = await api.supabaseSignIn(data.session.access_token, browserTimezone());
      await sb.auth.signOut({ scope: "local" }); // our cookie is the session from here on
      navigate(me.family_id == null ? "/setup" : "/", { replace: true });
    })().catch((e) => setError(e instanceof Error ? e.message : "Couldn't sign you in. Ask for a new link."));
  }, [navigate]);

  if (!error) return <Spinner label="Signing you in…" />;
  return (
    <Screen className="justify-center gap-6 px-6">
      <div className="text-center">
        <h1 className="font-display text-[26px] font-semibold tracking-[-0.02em]">That link didn’t work</h1>
        <p className="mt-2 text-[15px] leading-normal text-muted" role="alert">
          {error}
        </p>
      </div>
      <Link to="/login" replace className={primaryBtn}>
        Get a new link
      </Link>
    </Screen>
  );
}
