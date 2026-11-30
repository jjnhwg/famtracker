// Thin client for the Check-In API (services/checkin-api). Everything goes
// through /api on the same origin (see vite.config.ts), so cookies just work.
//
// Writes (check-in, rest day, goal) are NOT saved by the API itself: it
// publishes an event to Kafka and answers 202 with where the event landed.
// The consumer services update Postgres a moment later, which is why the UI
// re-reads the summary shortly after each write.

export type HabitKey = "walk" | "reading" | "water";
export type Role = "owner" | "member";

export const HABITS: { key: HabitKey; label: string; unit: string; verb: string; amounts: number[] }[] = [
  { key: "walk", label: "Walk", unit: "minutes", verb: "walked", amounts: [10, 20, 30, 45] },
  { key: "reading", label: "Reading", unit: "pages", verb: "read", amounts: [5, 10, 20, 30] },
  { key: "water", label: "Water", unit: "glasses", verb: "drank", amounts: [1, 2, 3, 4] },
];

export interface Me {
  userId: string;
  name: string;
  role: Role;
  familyId: string;
  familyName: string;
}

export interface Member {
  userId: string;
  name: string;
  role: Role;
  timezone: string;
  link?: string; // only the organizer sees links
}

export interface Family {
  familyId: string;
  name: string;
  you: Me;
  members: Member[];
}

export interface MemberSummary {
  userId: string;
  name: string;
  role: Role;
  streak: { current: number; best: number; lastDate: string | null };
  today: "done" | "rest" | "pending";
  week: Partial<Record<HabitKey, number>>;
  goals: Partial<Record<HabitKey, number>>;
}

export interface Summary {
  familyId: string;
  today: string;
  weekOf: string;
  members: MemberSummary[];
}

/** The API's 202 receipt: the event is safely in Kafka at this partition/offset. */
export interface Published {
  eventId: string;
  type: "HABIT_CHECKED_IN" | "HABIT_SKIPPED" | "GOAL_CHANGED";
  partition: number;
  offset: number;
}

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

// Set while on a member's private link (/m/<token>), so requests identify as
// that member even if this browser also has an organizer session.
let memberToken: string | null = null;
export function setMemberToken(token: string | null) {
  memberToken = token;
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const headers: Record<string, string> = {};
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (memberToken) headers["X-Member-Token"] = memberToken;
  const res = await fetch(`/api${path}`, {
    method,
    headers,
    credentials: "same-origin",
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!res.ok) {
    let msg = res.status >= 500 ? "The server is having trouble. Try again in a moment." : "Something went wrong. Please try again.";
    try {
      const data = await res.json();
      if (typeof data.detail === "string") msg = data.detail;
      else if (Array.isArray(data.detail) && data.detail[0]?.msg) msg = data.detail[0].msg.replace(/^Value error, /, "");
    } catch {
      /* not JSON (e.g. the proxy couldn't reach the API) */
    }
    throw new ApiError(res.status, msg);
  }
  return res.json() as Promise<T>;
}

/**
 * Publish an event, retrying on network errors and 5xx with the SAME eventId.
 * If a reply is lost after Kafka already has the event, the retry carries the
 * same id and the consumers' duplicate check skips it: no double counting.
 */
async function publish(path: string, body: Record<string, unknown>): Promise<Published> {
  const withId = { ...body, eventId: newEventId() };
  let last: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      return await request<Published>("POST", path, withId);
    } catch (e) {
      last = e;
      if (e instanceof ApiError && e.status < 500) throw e; // our mistake: retrying won't help
      await new Promise((r) => setTimeout(r, 400 * 2 ** attempt));
    }
  }
  throw last;
}

/** UUID v4. crypto.randomUUID only exists on https/localhost; phones on Wi-Fi use plain http. */
function newEventId(): string {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

export const api = {
  // ---- accounts
  me: async (): Promise<Me | null> => {
    try {
      return await request<Me>("GET", "/me");
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) return null;
      throw e;
    }
  },
  signup: (b: { name: string; email: string; password: string; familyName: string; timezone: string }) =>
    request<Me>("POST", "/auth/signup", b),
  login: (b: { email: string; password: string }) => request<Me>("POST", "/auth/login", b),
  logout: () => request<{ ok: true }>("POST", "/auth/logout"),
  openLink: (token: string) => request<Me>("GET", `/m/${encodeURIComponent(token)}`),

  family: (id: string) => request<Family>("GET", `/families/${id}`),
  addMember: (familyId: string, b: { name: string; timezone?: string }) =>
    request<Member & { link: string }>("POST", `/families/${familyId}/members`, b),
  resetLink: (userId: string) => request<{ userId: string; name: string; link: string }>("POST", `/members/${userId}/reset-link`),

  // ---- read side (what the consumers saved)
  summary: (familyId: string) => request<Summary>("GET", `/families/${familyId}/summary`),

  // ---- write side (→ Kafka)
  checkIn: (habit: HabitKey, amount: number, userId?: string) => publish("/checkins", { habit, amount, userId }),
  skip: (habit: HabitKey, userId?: string) => publish("/skips", { habit, userId }),
  setGoal: (habit: HabitKey, dailyTarget: number, userId?: string) => publish("/goals", { habit, dailyTarget, userId }),
};

export function browserTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "America/Los_Angeles";
  } catch {
    return "America/Los_Angeles";
  }
}

export function habitInfo(key: HabitKey) {
  return HABITS.find((h) => h.key === key)!;
}
