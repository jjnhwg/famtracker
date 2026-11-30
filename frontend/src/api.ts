// Thin client for the FastAPI backend. Everything is under /api on the same
// origin (Vite proxy in dev, CloudFront behavior in prod), so cookies just work.

export type Role = "owner" | "member" | "viewer";
export type Frequency = "daily" | "weekly";
export type CheckInStatus = "done" | "missed" | "excused";
export type DayStatus = CheckInStatus | "pending" | "future" | "before_start" | "none";

export interface Me {
  kind: Role;
  user_id: number;
  name: string;
  family_id: number | null;
  member_token: string | null;
}

export interface Member {
  id: number;
  name: string;
  role: Role;
  timezone: string;
  phone: string | null;
  link: string | null;
}

export interface RecentDay {
  date: string;
  status: DayStatus;
}

export interface Habit {
  id: number;
  family_id: number;
  title: string;
  assigned_user_id: number;
  assigned_name: string;
  timezone: string;
  frequency: Frequency;
  times_per_week: number | null;
  target_minutes: number | null;
  start_date: string;
  grace_hours: number;
  active: boolean;
  streak: { current: number; best: number; unit: "days" | "weeks" };
  today: {
    date: string;
    status: DayStatus;
    minutes: number | null;
    checkin_id: number | null;
    created_by: number | null;
    can_log_yesterday: boolean;
    week_done: number | null;
    week_required: number | null;
  };
  recent: RecentDay[]; // last 7 days, oldest first, ending today
}

export interface FeedItem {
  checkin_id: number;
  habit_id: number;
  habit_title: string;
  user_name: string;
  date: string;
  status: CheckInStatus;
  minutes: number | null;
  note: string | null;
  text: string;
  created_at: string;
}

export interface Family {
  id: number;
  name: string;
  you: Me;
  members: Member[];
  habits: Habit[];
  feed: FeedItem[];
}

export interface CheckIn {
  id: number;
  habit_id: number;
  date: string;
  status: CheckInStatus;
  minutes: number | null;
  note: string | null;
}

export interface CheckInResult {
  checkin: CheckIn;
  habit: Habit;
  message: string;
}

export interface Progress {
  habit: Habit;
  month: string;
  days: { date: string; status: DayStatus; minutes: number | null; checkin_id: number | null }[];
  weekly_minutes: { week_start: string; minutes: number }[];
  done_this_month: number;
}

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

// Set while viewing a member's private-link pages, so requests identify as
// that member even if this browser also has an owner session.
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
    let msg = "Something went wrong. Please try again.";
    try {
      const data = await res.json();
      if (typeof data.detail === "string") msg = data.detail;
      else if (Array.isArray(data.detail) && data.detail[0]?.msg) msg = data.detail[0].msg.replace(/^Value error, /, "");
    } catch {
      /* not JSON */
    }
    throw new ApiError(res.status, msg);
  }
  return res.json() as Promise<T>;
}

export const api = {
  me: () => request<Me | null>("GET", "/me"),
  // Members never sign in: their private link is the login.
  // Organizers sign in through Supabase (it sends the email); this trades its token for our session cookie.
  supabaseSignIn: (access_token: string, timezone: string) => request<Me>("POST", "/auth/supabase", { access_token, timezone }),
  createFamily: (b: { name: string; your_name: string; timezone: string }) => request<Family>("POST", "/families", b),
  logout: () => request<{ ok: true }>("POST", "/auth/logout"),

  openLink: (token: string) => request<Family>("GET", `/m/${encodeURIComponent(token)}`),
  family: (id: number) => request<Family>("GET", `/families/${id}`),
  addMember: (familyId: number, b: { name: string; role: "member" | "viewer"; timezone?: string }) =>
    request<{ member: Member; link: string }>("POST", `/families/${familyId}/members`, b),
  updateMember: (id: number, b: Partial<Pick<Member, "name" | "timezone" | "phone">>) =>
    request<Member>("PATCH", `/members/${id}`, b),
  resetLink: (id: number) => request<{ member: Member; link: string }>("POST", `/members/${id}/reset-link`),

  createHabit: (
    familyId: number,
    b: {
      title: string;
      assigned_user_id: number;
      frequency: Frequency;
      times_per_week?: number | null;
      target_minutes?: number | null;
      start_date?: string;
      grace_hours: number;
    },
  ) => request<Habit>("POST", `/families/${familyId}/habits`, b),
  habit: (id: number) => request<Habit>("GET", `/habits/${id}`),
  updateHabit: (id: number, b: Partial<Pick<Habit, "title" | "target_minutes" | "grace_hours" | "active">>) =>
    request<Habit>("PATCH", `/habits/${id}`, b),
  progress: (id: number, month?: string) =>
    request<Progress>("GET", `/habits/${id}/progress${month ? `?month=${month}` : ""}`),

  checkIn: (habitId: number, b: { date?: string; status?: CheckInStatus; minutes?: number | null } = {}) =>
    request<CheckInResult>("POST", `/habits/${habitId}/checkins`, b),
  editCheckIn: (id: number, b: { status?: CheckInStatus; minutes?: number | null }) =>
    request<CheckIn>("PATCH", `/checkins/${id}`, b),
  deleteCheckIn: (id: number) => request<{ ok: true }>("DELETE", `/checkins/${id}`),
};

// ---------------------------------------------------------------- utils ----

export function browserTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "America/Los_Angeles";
  } catch {
    return "America/Los_Angeles";
  }
}

export function parseDate(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(iso: string, n: number): string {
  const d = parseDate(iso);
  d.setDate(d.getDate() + n);
  return toIso(d);
}

export function toIso(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function dayLabel(iso: string, todayIso: string): string {
  if (iso === todayIso) return "Today";
  if (iso === addDays(todayIso, -1)) return "Yesterday";
  return parseDate(iso).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
}

export function streakText(h: Habit): string {
  const n = h.streak.current;
  if (h.streak.unit === "weeks") return n === 1 ? "1 week in a row" : `${n} weeks in a row`;
  return n === 1 ? "1 day in a row" : `${n} days in a row`;
}

/** "Walk 20 minutes" → "Did you walk 20 minutes today?" */
export function checkInQuestion(title: string): string {
  const t = title.trim();
  const lower = /^[A-Z][a-z]/.test(t) ? t[0].toLowerCase() + t.slice(1) : t;
  return `Did you ${lower} today?`;
}

export function scheduleText(h: Pick<Habit, "frequency" | "times_per_week">): string {
  return h.frequency === "daily" ? "Every day" : `${h.times_per_week}× a week`;
}
