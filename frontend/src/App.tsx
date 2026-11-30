import { useEffect, useState } from "react";
import { Navigate, Route, Routes, useNavigate, useParams } from "react-router-dom";
import type { Me } from "./api";
import { api, setMemberToken } from "./api";
import { Screen, Spinner } from "./components/Layout";
import Login from "./pages/Login";
import People from "./pages/People";
import Today from "./pages/Today";

/**
 * "/"            organizer (session cookie) or a member who opened their link before (member cookie)
 * "/m/:token"    a member's private link: the link IS the login
 * "/people"      add family members, copy / reset their links (organizer)
 * "/login"       organizer sign up / log in
 */
export default function App() {
  return (
    <Routes>
      <Route path="/m/:token" element={<MemberLink />} />
      <Route path="/login" element={<Login />} />
      <Route path="/" element={<SignedIn page="today" />} />
      <Route path="/people" element={<SignedIn page="people" />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

function SignedIn({ page }: { page: "today" | "people" }) {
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
  return page === "today" ? <Today me={me} base="" /> : <People me={me} base="" />;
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
  return <Today me={me} base={`/m/${token}`} />;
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
