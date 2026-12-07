import { useOutletContext } from "react-router-dom";
import type { Me } from "./api";

/** Who is signed in, and the URL prefix their pages live under ("" or "/m/<token>"). */
export interface Session {
  me: Me;
  base: string;
}

export function useSession(): Session {
  return useOutletContext<Session>();
}

/**
 * The organizer lands on the circle (everyone's streaks); members land on
 * their own check-in, like the design's "their daily check-in" screen.
 */
export function paths({ me, base }: Session) {
  const owner = me.role === "owner";
  return {
    circle: owner ? "/" : `${base}/family`,
    checkin: owner ? "/checkin" : base || "/",
    leaderboard: `${base}/leaderboard`,
    habit: `${base}/habit`,
    invite: "/invite",
    settings: `${base}/settings`,
  };
}
