// Thin client for the Check-In API (services/checkin-api). Everything goes
// through /api on the same origin (see vite.config.ts), so cookies just work.
//
// Writes (check-in, rest day, undo, goal) are NOT saved by the API itself: it
// publishes an event to Kafka and answers 202 with where the event landed.
// The consumer services update Postgres a moment later, which is why the UI
// re-reads the summary shortly after each write.

import type { FaceSpec } from "./components/Face";

/** A built-in habit, or the name of one someone made up ("Stretch", "Practice piano"). */
export type PresetKey = "walk" | "reading" | "water";
export type HabitKey = string;
export type Role = "owner" | "member";

export const HABITS: { key: PresetKey; label: string; unit: string; verb: string; amounts: number[] }[] = [
  { key: "walk", label: "Walk", unit: "minutes", verb: "walked", amounts: [10, 20, 30, 45] },
  { key: "reading", label: "Reading", unit: "pages", verb: "read", amounts: [5, 10, 20, 30] },
  { key: "water", label: "Water", unit: "glasses", verb: "drank", amounts: [2, 4, 6, 8] },
];

export interface Me {
  userId: string;
  name: string;
  role: Role;
  familyId: string;
  familyName: string;
  /** The face they built (components/Face.tsx); null: show their initial. */
  face?: FaceSpec | null;
}

/** One of your group profiles that this phone (or your account) can switch to. */
export interface Group {
  userId: string;
  name: string;
  familyId: string;
  familyName: string;
  active: boolean;
}

export interface Groups {
  hasAccount: boolean;
  email: string | null;
  groups: Group[];
}

export interface Member {
  userId: string;
  name: string;
  role: Role;
  timezone: string;
  face?: FaceSpec | null;
  link?: string; // only the organizer sees links
}

export interface Family {
  familyId: string;
  name: string;
  you: Me;
  members: Member[];
}

export type DayStatus = "done" | "rest" | "pending";

export interface Streak {
  current: number;
  best: number;
  lastDate: string | null;
}

/** The last 7 days as logged, by ISO date ("2026-12-08"). Missing: not logged. */
export interface DayLog {
  days?: Record<string, "done" | "rest">; // left out for streaks saved before day history was kept
  amounts?: Record<string, number>;
  /** Why a day was a rest day, when they said. */
  notes?: Record<string, string>;
}

export type HabitStreak = Streak & DayLog & { today: DayStatus };

export interface MemberSummary {
  userId: string;
  name: string;
  role: Role;
  face?: FaceSpec | null;
  /** Overall, for ranking people: their longest current habit streak. */
  streak: Streak;
  /** Overall: "done" once every habit is covered today. */
  today: DayStatus;
  /** Each habit's own streak and today (older APIs leave it out). */
  streaks?: Partial<Record<HabitKey, HabitStreak>>;
  week: Partial<Record<HabitKey, number>>;
  goals: Partial<Record<HabitKey, number>>;
  units?: Partial<Record<HabitKey, string>>; // custom habits' units (older APIs leave it out)
}

export interface Summary {
  familyId: string;
  today: string;
  weekOf: string;
  members: MemberSummary[];
}

/** One person's last few weeks, per habit, starting on a Monday ("from"). */
export interface History {
  userId: string;
  today: string;
  from: string;
  habits: Partial<Record<HabitKey, DayLog>>;
}

/** The API's 202 receipt: the event is safely in Kafka at this partition/offset. */
export interface Published {
  eventId: string;
  type: "HABIT_CHECKED_IN" | "HABIT_SKIPPED" | "HABIT_UNDONE" | "GOAL_CHANGED";
  partition: number;
  offset: number;
}

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

// The member this tab belongs to, once their private link (/m/<token>) has been
// opened here. Requests carry it as a header, so they identify as that member even
// if this browser also has an organizer session (the organizer testing a link).
// It lives in sessionStorage (this tab only), never in the URL: the address bar
// shows plain paths like /family, so copying a page address shares no login.
const TAB_TOKEN_KEY = "memberToken";

function readTabToken(): string | null {
  try {
    return sessionStorage.getItem(TAB_TOKEN_KEY);
  } catch {
    return null; // storage blocked: the member cookie still signs them in
  }
}

let memberToken: string | null = readTabToken();

export function setMemberToken(token: string | null) {
  memberToken = token;
  try {
    if (token) sessionStorage.setItem(TAB_TOKEN_KEY, token);
    else sessionStorage.removeItem(TAB_TOKEN_KEY);
  } catch {
    /* storage blocked: keep it in memory for this page load */
  }
}

export function hasMemberToken(): boolean {
  return memberToken !== null;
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
  /** offerAccount: this phone now has 2+ groups and no account, so offer one. */
  openLink: (token: string) => request<Me & { offerAccount: boolean }>("GET", `/m/${encodeURIComponent(token)}`),
  groups: () => request<Groups>("GET", "/groups"),
  switchGroup: (userId: string) => request<Me & { token: string }>("POST", "/groups/switch", { userId }),
  setFace: (face: FaceSpec) => request<Me>("PUT", "/me/face", face),
  clearFace: () => request<Me>("DELETE", "/me/face"),
  createAccount: (b: { email: string; password: string }) => request<{ ok: true; email: string }>("POST", "/accounts", b),

  family: (id: string) => request<Family>("GET", `/families/${id}`),
  addMember: (familyId: string, b: { name: string; timezone?: string }) =>
    request<Member & { link: string }>("POST", `/families/${familyId}/members`, b),
  resetLink: (userId: string) => request<{ userId: string; name: string; link: string }>("POST", `/members/${userId}/reset-link`),

  // ---- read side (what the consumers saved)
  summary: (familyId: string) => request<Summary>("GET", `/families/${familyId}/summary`),
  history: (familyId: string, userId: string) =>
    request<History>("GET", `/families/${familyId}/members/${encodeURIComponent(userId)}/history`),

  // ---- write side (→ Kafka)
  /** date: an earlier day (editing it). replace: this is that day's whole amount, not added to it. */
  checkIn: (habit: HabitKey, amount: number, userId?: string, unit?: string, edit?: { date: string; replace?: boolean }) =>
    publish("/checkins", { habit, amount, userId, unit: isPreset(habit) ? undefined : unit, ...edit }),
  /** reason: why they're resting, shown to the family (optional). */
  skip: (habit: HabitKey, userId?: string, date?: string, reason?: string) =>
    publish("/skips", { habit, userId, date, reason: reason?.trim() || undefined }),
  /** Take back a day's check-ins and rest day for this habit (default: today). */
  undo: (habit: HabitKey, userId?: string, date?: string) => publish("/undos", { habit, userId, date }),
  setGoal: (habit: HabitKey, dailyTarget: number, userId?: string, unit?: string) =>
    publish("/goals", { habit, dailyTarget, userId, unit: isPreset(habit) ? undefined : unit }),
};

export function browserTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "America/Los_Angeles";
  } catch {
    return "America/Los_Angeles";
  }
}

export function isPreset(key: HabitKey): key is PresetKey {
  return HABITS.some((h) => h.key === key);
}

/** Same cleanup the API does, so "  Walk " is the built-in walk and the preview matches what's saved. */
export function normalizeHabitName(raw: string): string {
  const v = raw.split(/\s+/).filter(Boolean).join(" ");
  return isPreset(v.toLowerCase()) ? v.toLowerCase() : v;
}

/** Tap-to-pick units for a habit you make; anything else can be typed. */
export const UNIT_CHIPS = ["minutes", "pages", "reps"];

/** Label, unit and quick amounts for any habit; custom ones derive theirs from the unit and target. */
export function habitInfo(key: HabitKey, unit?: string, target?: number) {
  const preset = HABITS.find((h) => h.key === key);
  if (preset) return preset;
  const u = unit || "times";
  return { key, label: key, unit: u, verb: "did", amounts: quickAmounts(u, target) };
}

function quickAmounts(unit: string, target?: number): number[] {
  if (!target) return customTargets(unit);
  const raw = [Math.round(target / 2), target, Math.round(target * 1.5), target * 2];
  const out = [...new Set(raw.filter((n) => n > 0 && n <= 1440))];
  return out.length >= 2 ? out : customTargets(unit);
}

/**
 * Unit for a yes/no habit ("Wake up early"): no amount, you either did it or not.
 * Saved as a goal of 1 with this unit, and each check-in logs 1.
 */
export const YES_NO = "done";

export function isYesNo(h: { key: HabitKey; unit?: string }): boolean {
  return !isPreset(h.key) && h.unit === YES_NO;
}

/** Daily targets offered for a custom habit, by unit. */
export function customTargets(unit: string): number[] {
  return { minutes: [5, 10, 15, 30], times: [1, 2, 3, 5], reps: [10, 20, 30, 50], pages: [5, 10, 20, 30] }[unit] ?? [1, 5, 10, 20];
}

// ---- habits as people see them: "Walk 20 minutes", "Did Mom read 10 pages today?"
// A person's habit is a daily goal (GOAL_CHANGED): a built-in one, or one they named.

export interface UserHabit {
  key: HabitKey;
  target: number;
  unit?: string; // custom habits only
}

/** Daily targets offered when picking a habit. */
export const TARGETS: Record<PresetKey, number[]> = { walk: [10, 20, 30, 60], reading: [5, 10, 20, 30], water: [4, 6, 8, 10] };

const WORDS: Record<PresetKey, { Verb: string; verb: string; past: string; one: string; many: string }> = {
  walk: { Verb: "Walk", verb: "walk", past: "walked", one: "minute", many: "minutes" },
  reading: { Verb: "Read", verb: "read", past: "read", one: "page", many: "pages" },
  water: { Verb: "Drink", verb: "drink", past: "drank", one: "glass of water", many: "glasses of water" },
};

/** Built-ins first (in their usual order), then custom habits by name. */
export function habitsOf(m: MemberSummary): UserHabit[] {
  const preset = HABITS.filter((h) => m.goals[h.key]).map((h) => ({ key: h.key as HabitKey, target: m.goals[h.key]! }));
  const custom = Object.keys(m.goals)
    .filter((k) => !isPreset(k) && m.goals[k])
    .sort((a, b) => a.localeCompare(b))
    .map((k) => ({ key: k, target: m.goals[k]!, unit: m.units?.[k] }));
  return [...preset, ...custom];
}

/** "1 minute", "3 times", "1 rep" */
export function amountText(key: HabitKey, n: number, unit?: string): string {
  if (isPreset(key)) {
    const w = WORDS[key];
    return `${n} ${n === 1 ? w.one : w.many}`;
  }
  const u = unit || "times";
  if (u === YES_NO) return "";
  if (n === 1) {
    if (u === "times") return "once";
    if (u.endsWith("s") && !u.endsWith("ss")) return `1 ${u.slice(0, -1)}`;
  }
  return `${n} ${u}`;
}

const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

/** "Walk 20 minutes" · "Stretch 10 minutes" */
export function habitLabel(h: UserHabit): string {
  const verb = isPreset(h.key) ? WORDS[h.key].Verb : h.key;
  return `${verb} ${amountText(h.key, h.target, h.unit)}`.trim();
}

/** "Did you walk 20 minutes today?" / "Did Mom stretch 10 minutes today?" */
export function habitQuestion(h: UserHabit, who: string): string {
  const verb = isPreset(h.key) ? WORDS[h.key].verb : lower(h.key);
  return `Did ${who} ${`${verb} ${amountText(h.key, h.target, h.unit)}`.trim()} today?`;
}

/** "Mom walked 20 minutes" · "Mom logged stretch: 10 minutes" */
export function habitPast(key: HabitKey, n: number, who: string, unit?: string): string {
  if (isPreset(key)) return `${who} ${WORDS[key].past} ${amountText(key, n)}`;
  if (unit === YES_NO) return `${who} checked off ${lower(key)}`;
  return `${who} logged ${lower(key)}: ${amountText(key, n, unit)}`;
}

/**
 * The member as seen through one habit: its own streak and today, so the
 * streak card and week dots show that habit alone. Older APIs without
 * per-habit streaks fall back to the person's overall numbers.
 */
export function forHabit(m: MemberSummary, key: HabitKey): MemberSummary & { log?: DayLog } {
  if (!m.streaks) return m;
  const s = m.streaks[key];
  return { ...m, streak: s ?? { current: 0, best: 0, lastDate: null }, today: s?.today ?? "pending", log: s ?? { days: {} } };
}

/** Up to 3 habits each, so it stays easy. */
export const MAX_HABITS = 3;

/** Why this habit is a rest day today, if they said. */
export function restReason(m: MemberSummary, key: HabitKey, today: string): string | undefined {
  const s = m.streaks?.[key];
  return s?.today === "rest" ? s.notes?.[today] : undefined;
}

/** How many of the member's habits are covered (done or rest) today. */
export function habitsCovered(m: MemberSummary): { covered: number; total: number } {
  const habits = habitsOf(m);
  const covered = m.streaks ? habits.filter((h) => forHabit(m, h.key).today !== "pending").length : m.today === "pending" ? 0 : habits.length;
  return { covered, total: habits.length };
}

// ---- the last 7 days, as dots

export type DayKind = "done" | "rest" | "missed" | "pending";

export function addDays(iso: string, n: number): string {
  const d = new Date(`${iso}T12:00:00`);
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/**
 * The days as logged, when the API sends them (m.log.days). Otherwise
 * reconstructed from the streak (current run + last day): the run's days are
 * done, today is pending until checked in, and everything else counts as missed.
 */
export function lastSevenDays(m: MemberSummary & { log?: DayLog }, today: string): { date: string; label: string; kind: DayKind }[] {
  const logged = m.log?.days;
  if (logged) {
    return [6, 5, 4, 3, 2, 1, 0].map((i) => {
      const date = addDays(today, -i);
      const label = new Date(`${date}T12:00:00`).toLocaleDateString(undefined, { weekday: "narrow" });
      return { date, label, kind: date === today ? m.today : (logged[date] ?? "missed") };
    });
  }
  const { current, lastDate } = m.streak;
  const start = lastDate && current > 0 ? addDays(lastDate, -(current - 1)) : lastDate;
  const out = [];
  for (let i = 6; i >= 0; i--) {
    const date = addDays(today, -i);
    let kind: DayKind;
    if (date === today) kind = m.today;
    else if (lastDate && start && date >= start && date <= lastDate) kind = "done";
    else kind = "missed";
    const label = new Date(`${date}T12:00:00`).toLocaleDateString(undefined, { weekday: "narrow" });
    out.push({ date, label, kind: kind === "pending" && date !== today ? "missed" : kind });
  }
  return out;
}
