import { useState } from "react";
import type { Family, Habit, Member } from "../api";
import { api, scheduleText } from "../api";
import { CheckIcon } from "./Icons";

export function nameFor(h: Habit, family: Family) {
  return h.assigned_user_id === family.you.user_id ? "You" : h.assigned_name;
}

export function habitLine(h: Habit) {
  return h.frequency === "daily" ? h.title : `${h.title} · ${scheduleText(h)}`;
}

/** Right side of a person's card: "Done", or a way to get it done (mark yours, nudge theirs). */
export function TodayAction({ h, mine, member, onChange }: { h: Habit; mine: boolean; member?: Member; onChange: (h: Habit) => void }) {
  const [nudged, setNudged] = useState(false);
  const [busy, setBusy] = useState(false);
  const status = h.today.status;
  const pill = "inline-flex items-center gap-1 rounded-full bg-chip px-2.5 py-1.5 text-[13px] font-semibold";
  const outline =
    "inline-flex min-h-9 items-center rounded-full border border-ember bg-white px-3 py-1.5 text-[13px] font-semibold text-ember hover:bg-paper active:bg-paper disabled:opacity-60";

  if (status === "done")
    return (
      <span className={pill}>
        <CheckIcon size={14} />
        Done
      </span>
    );
  if (status === "excused") return <span className={`${pill} text-muted`}>Rest day</span>;
  if (status === "before_start") return <span className={`${pill} text-muted`}>Starts {h.start_date}</span>;

  if (mine)
    return (
      <button
        type="button"
        className={outline}
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          try {
            onChange((await api.checkIn(h.id)).habit);
          } finally {
            setBusy(false);
          }
        }}
      >
        {busy ? "Saving…" : "Mark done"}
      </button>
    );

  if (!member?.link) return null;
  // A nudge is a pre-written text with their link; iOS, Android and macOS Messages accept "sms:?&body=".
  const body = `Hi ${member.name}! Quick reminder to check in today: ${member.link}`;
  return (
    <a href={`sms:${member.phone ?? ""}?&body=${encodeURIComponent(body)}`} onClick={() => setNudged(true)} className={outline}>
      {nudged ? (
        <span className="inline-flex items-center gap-1">
          Nudged <CheckIcon size={14} />
        </span>
      ) : (
        "Send a nudge"
      )}
    </a>
  );
}
