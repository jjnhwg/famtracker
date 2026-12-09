import { useEffect, useState } from "react";
import { Navigate, Outlet, Route, Routes, useNavigate, useParams } from "react-router-dom";
import type { Me } from "./api";
import { api, hasMemberToken, setMemberToken } from "./api";
import { Screen, Spinner } from "./components/Layout";
import CheckIn from "./pages/CheckIn";
import Circle from "./pages/Circle";
import HabitSetup from "./pages/HabitSetup";
import Invite from "./pages/Invite";
import Leaderboard from "./pages/Leaderboard";
import Login from "./pages/Login";
import Settings from "./pages/Settings";
import type { Session } from "./session";
import { useSession } from "./session";

/**
 * Everyone uses the same plain URLs (no login code in the address bar):
 *   "/"          organizer: everyone's streaks · member: their check-in
 *   "/family"    everyone's streaks (members)
 *   "/leaderboard" everyone ranked by weekly goal progress / streaks
 *   "/checkin"   your check-in (organizer: ?for=<userId> logs for someone)
 *   "/habit"     pick / change a habit (organizer: ?for=<userId>)
 *   "/invite"    invite someone, copy / reset links (organizer)
 *   "/settings"  your profile + appearance (and sign out for the organizer)
 * A member's private link (the link IS the login):
 *   "/m/:token"  signs this browser in as them, then swaps the URL for "/" so the
 *                code never stays in the address bar or the Back history.
 *                Old bookmarks like "/m/:token/family" land on "/family".
 */
export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/m/:token/*" element={<MemberLink />} />
      <Route element={<SignedIn />}>
        <Route path="/" element={<Home />} />
        <Route path="/family" element={<Circle />} />
        <Route path="/leaderboard" element={<Leaderboard />} />
        <Route path="/checkin" element={<CheckIn />} />
        <Route path="/habit" element={<HabitSetup />} />
        <Route path="/invite" element={<Invite />} />
        <Route path="/settings" element={<Settings />} />
        <Route path="/people" element={<Navigate to="/invite" replace />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

function Home() {
  return useSession().me.role === "owner" ? <Circle /> : <CheckIn />;
}

function SignedIn() {
  const navigate = useNavigate();
  const [me, setMe] = useState<Me | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const sentTabToken = hasMemberToken();
      let m = await api.me();
      // This tab's member link was reset: forget it and try the cookies instead.
      if (!m && sentTabToken) {
        setMemberToken(null);
        m = await api.me();
      }
      if (cancelled) return;
      if (m) setMe(m);
      else navigate("/login", { replace: true });
    })().catch((e) => !cancelled && setError(e instanceof Error ? e.message : "Couldn't reach the server."));
    return () => {
      cancelled = true;
    };
  }, [navigate]);

  if (error) return <Unreachable message={error} />;
  if (!me) return <Spinner />;
  return <Outlet context={{ me } satisfies Session} />;
}

/** Opens a private link: the server sets the member cookie, this tab remembers who it is, then the code leaves the URL. */
function MemberLink() {
  const { token = "", "*": rest = "" } = useParams();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.openLink(token).then(
      () => {
        setMemberToken(token);
        navigate(`/${rest}`, { replace: true }); // replace: Back can't bring the code back either
      },
      (e) => setError(e instanceof Error ? e.message : "This link doesn't work."),
    );
  }, [token, rest, navigate]);

  if (error) return <Unreachable message={error} />;
  return <Spinner />;
}

function Unreachable({ message }: { message: string }) {
  return (
    <Screen className="items-center justify-center px-6 text-center">
      <p className="font-display text-2xl font-semibold">{message}</p>
      <button onClick={() => window.location.reload()} className="mt-4 rounded-xl px-4 py-3 text-[15px] font-semibold underline">
        Try again
      </button>
    </Screen>
  );
}
