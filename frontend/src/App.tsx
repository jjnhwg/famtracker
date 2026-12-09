import { useCallback, useEffect, useState } from "react";
import { Navigate, Outlet, Route, Routes, useLocation, useNavigate, useParams } from "react-router-dom";
import type { Group, Me } from "./api";
import { api, hasMemberToken, setMemberToken } from "./api";
import { Screen, Spinner } from "./components/Layout";
import AccountPage, { AccountForm } from "./pages/Account";
import BuildFace from "./pages/BuildFace";
import CheckIn from "./pages/CheckIn";
import Circle from "./pages/Circle";
import HabitSetup from "./pages/HabitSetup";
import Invite from "./pages/Invite";
import Leaderboard from "./pages/Leaderboard";
import Login from "./pages/Login";
import Person from "./pages/Person";
import Settings from "./pages/Settings";
import type { Session } from "./session";
import { useSession } from "./session";

/**
 * Everyone uses the same plain URLs (no login code in the address bar):
 *   "/"          organizer: everyone's streaks · member: their check-in
 *   "/family"    everyone's streaks (members)
 *   "/family/:userId" one person up close: each habit's streak, week, last 4 weeks
 *   "/leaderboard" everyone ranked by weekly goal progress / streaks
 *   "/checkin"   your check-in (organizer: ?for=<userId> logs for someone)
 *   "/habit"     pick / change a habit (organizer: ?for=<userId>)
 *   "/invite"    invite someone, copy / reset links (organizer)
 *   "/settings"  your profile + appearance, your groups (members), sign out
 *   "/face"      build your little face (hair, glasses, hat, color) for your avatar
 *   "/account"   a member in several groups makes an account (their key ring)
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
        <Route path="/family/:userId" element={<Person />} />
        <Route path="/leaderboard" element={<Leaderboard />} />
        <Route path="/checkin" element={<CheckIn />} />
        <Route path="/habit" element={<HabitSetup />} />
        <Route path="/invite" element={<Invite />} />
        <Route path="/settings" element={<Settings />} />
        <Route path="/face" element={<BuildFace />} />
        <Route path="/account" element={<AccountPage />} />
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
  const location = useLocation();
  const offerAccount = (location.state as { offerAccount?: boolean } | null)?.offerAccount === true;
  const closeOffer = useCallback(() => navigate(location.pathname, { replace: true, state: null }), [navigate, location.pathname]);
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
  if (offerAccount && me.role === "member") return <OfferAccount onClose={closeOffer} />;
  return <Outlet context={{ me, setMe } satisfies Session} />;
}

/**
 * Opens a private link: the server sets the member cookie, this tab remembers who it is,
 * then the code leaves the URL. If this phone now has 2+ groups, the next page offers an account.
 */
function MemberLink() {
  const { token = "", "*": rest = "" } = useParams();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.openLink(token).then(
      (me) => {
        setMemberToken(token);
        // replace: Back can't bring the code back either
        navigate(`/${rest}`, { replace: true, state: me.offerAccount ? { offerAccount: true } : null });
      },
      (e) => setError(e instanceof Error ? e.message : "This link doesn't work."),
    );
  }, [token, rest, navigate]);

  if (error) return <Unreachable message={error} />;
  return <Spinner />;
}

/** "You're in 2 groups: make an account?" Shown once, right after opening the second group's link. */
function OfferAccount({ onClose }: { onClose: () => void }) {
  const [groups, setGroups] = useState<Group[] | null>(null);

  useEffect(() => {
    api.groups().then((g) => (g.hasAccount ? onClose() : setGroups(g.groups)), onClose);
  }, [onClose]);

  if (!groups) return <Spinner />;
  return (
    <Screen className="px-6 pb-8 pt-12">
      <AccountForm groups={groups} onDone={onClose} onSkip={onClose} />
    </Screen>
  );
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
