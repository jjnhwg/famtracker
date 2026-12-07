import { useEffect, useState } from "react";
import { Navigate, Outlet, Route, Routes, useNavigate, useParams } from "react-router-dom";
import type { Me } from "./api";
import { api, setMemberToken } from "./api";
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
 * Signed in with a cookie (organizer, or a member who opened their link before):
 *   "/"          organizer: everyone's streaks · member: their check-in
 *   "/family"    everyone's streaks (members)
 *   "/leaderboard" everyone ranked by weekly goal progress / streaks
 *   "/checkin"   your check-in (organizer: ?for=<userId> logs for someone)
 *   "/habit"     pick / change a habit (organizer: ?for=<userId>)
 *   "/invite"    invite someone, copy / reset links (organizer)
 *   "/settings"  your profile + appearance (and sign out for the organizer)
 * A member's private link (the link IS the login):
 *   "/m/:token"  their check-in · "/m/:token/family" · "/m/:token/habit" · "/m/:token/settings"
 */
export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/m/:token" element={<MemberLink />}>
        <Route index element={<CheckIn />} />
        <Route path="family" element={<Circle />} />
        <Route path="leaderboard" element={<Leaderboard />} />
        <Route path="habit" element={<HabitSetup />} />
        <Route path="settings" element={<Settings />} />
      </Route>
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
    setMemberToken(null);
    api
      .me()
      .then((m) => (m ? setMe(m) : navigate("/login", { replace: true })))
      .catch((e) => setError(e instanceof Error ? e.message : "Couldn't reach the server."));
  }, [navigate]);

  if (error) return <Unreachable message={error} />;
  if (!me) return <Spinner />;
  return <Outlet context={{ me, base: "" } satisfies Session} />;
}

function MemberLink() {
  const { token = "" } = useParams();
  const [me, setMe] = useState<Me | null>(null);
  const [error, setError] = useState<string | null>(null);
  setMemberToken(token); // set during render so the first fetch below already carries it

  useEffect(() => {
    api.openLink(token).then(setMe, (e) => setError(e instanceof Error ? e.message : "This link doesn't work."));
    return () => setMemberToken(null);
  }, [token]);

  if (error) return <Unreachable message={error} />;
  if (!me) return <Spinner />;
  return <Outlet context={{ me, base: `/m/${token}` } satisfies Session} />;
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
