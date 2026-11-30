import { useEffect } from "react";
import { Navigate, Outlet, Route, Routes, useParams } from "react-router-dom";
import { setMemberToken } from "./api";
import CreateHabit from "./pages/CreateHabit";
import FamilyPage from "./pages/Family";
import Feed from "./pages/Feed";
import GroupMonth from "./pages/GroupMonth";
import HabitDetail from "./pages/HabitDetail";
import Home from "./pages/Home";
import Invite from "./pages/Invite";
import Login from "./pages/Login";
import MemberHome from "./pages/MemberHome";
import Setup from "./pages/Setup";
import SignInVerify from "./pages/SignInVerify";

/** Member pages live under /m/<token>: the private link is the login. */
function MemberScope() {
  const { token } = useParams();
  setMemberToken(token ?? null); // set during render so children's first fetch has it
  useEffect(() => () => setMemberToken(null), []);
  return <Outlet />;
}

function OwnerScope() {
  setMemberToken(null);
  return <Outlet />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/m/:token" element={<MemberScope />}>
        <Route index element={<MemberHome />} />
        <Route path="habits/:habitId" element={<HabitDetail />} />
        <Route path="feed" element={<Feed />} />
        <Route path="month" element={<GroupMonth />} />
      </Route>
      <Route element={<OwnerScope />}>
        <Route path="/" element={<Home />} />
        <Route path="/login" element={<Login />} />
        <Route path="/signin/verify" element={<SignInVerify />} />
        <Route path="/setup" element={<Setup />} />
        <Route path="/invite" element={<Invite />} />
        <Route path="/family" element={<FamilyPage />} />
        <Route path="/habits/new" element={<CreateHabit />} />
        <Route path="/habits/:habitId" element={<HabitDetail />} />
        <Route path="/feed" element={<Feed />} />
        <Route path="/month" element={<GroupMonth />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
