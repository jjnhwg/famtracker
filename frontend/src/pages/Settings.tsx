import { Link, useNavigate } from "react-router-dom";
import { api } from "../api";
import { AppearancePicker } from "../components/AppearancePicker";
import { BackIcon, ForwardIcon, SparkIcon } from "../components/Icons";
import { Avatar } from "../components/Layout";
import { Shell } from "../components/Shell";
import { paths, useSession } from "../session";

/** Your profile (who you are, which group) and app settings like Appearance. */
export default function Settings() {
  const session = useSession();
  const { me, base } = session;
  const p = paths(session);
  const navigate = useNavigate();
  const owner = me.role === "owner";

  async function signOut() {
    await api.logout();
    navigate("/login", { replace: true });
  }

  return (
    <Shell active="settings">
      <header className="flex items-center gap-1 px-3 pb-1 pt-5 lg:hidden">
        <Link to={owner ? p.circle : p.checkin} aria-label="Back" className="flex h-11 w-11 items-center justify-center rounded-full active:bg-chip">
          <BackIcon />
        </Link>
        <span className="text-[15px] font-semibold">Settings</span>
      </header>

      <div className="flex flex-col gap-6 px-5 pb-6 pt-3 lg:max-w-[560px] lg:p-0">
        <h1 className="font-display text-[30px] font-semibold leading-[1.15] tracking-[-0.02em] lg:text-[36px]">Settings</h1>

        <section className="flex flex-col gap-2.5">
          <h2 className="text-sm font-semibold">Profile</h2>
          <div className="flex items-center gap-4 rounded-[20px] border border-line bg-surface p-[18px]">
            <Avatar name={me.name} size="xl" dark />
            <div className="min-w-0">
              <div className="truncate font-display text-[22px] font-semibold leading-tight">{me.name}</div>
              <div className="mt-1 text-[15px] text-muted">
                {owner ? "Organizer" : "Member"} · {me.familyName}
              </div>
            </div>
          </div>
          <Link
            to={p.habit}
            className="flex min-h-[52px] items-center gap-3 rounded-[14px] border border-line bg-surface px-4 text-[15px] font-semibold active:bg-chip"
          >
            <SparkIcon />
            <span className="flex-grow">My habit</span>
            <ForwardIcon size={18} className="text-muted" />
          </Link>
        </section>

        <AppearancePicker />

        {owner && !base && (
          <button
            type="button"
            onClick={signOut}
            className="flex h-[52px] items-center justify-center rounded-[14px] border border-field bg-surface text-[15px] font-semibold text-ink active:bg-chip"
          >
            Sign out
          </button>
        )}
      </div>
    </Shell>
  );
}
