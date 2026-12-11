import { useOutletContext } from "react-router-dom";
import type { Me } from "./api";

/** Who is signed in. Organizer and members share the same plain URLs. */
export interface Session {
  me: Me;
  /** After a change to you (like a new face), so every screen shows it right away. */
  setMe: (me: Me) => void;
}

export function useSession(): Session {
  return useOutletContext<Session>();
}

/**
 * The organizer lands on the circle (everyone's streaks); members land on
 * their own check-in, like the design's "their daily check-in" screen.
 */
export function paths({ me }: Session) {
  const owner = me.role === "owner";
  return {
    circle: owner ? "/" : "/family",
    checkin: owner ? "/checkin" : "/",
    leaderboard: "/leaderboard",
    habit: "/habit",
    invite: "/invite",
    settings: "/settings",
  };
}
