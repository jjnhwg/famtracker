import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { asFace, FaceSvg } from "./Face";
import { BackIcon } from "./Icons";

export function Page({
  title,
  back,
  right,
  children,
}: {
  title?: ReactNode;
  back?: string;
  right?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="mx-auto min-h-dvh max-w-lg px-4 pb-20 pt-[max(1rem,env(safe-area-inset-top))]">
      {(title || back || right) && (
        <header className="mb-5 flex items-center gap-1">
          {back && (
            <Link to={back} className="-ml-3 flex h-11 w-11 items-center justify-center rounded-full active:bg-chip" aria-label="Back">
              <BackIcon />
            </Link>
          )}
          <h1 className="flex-1 font-display text-2xl font-semibold leading-tight tracking-tight">{title}</h1>
          {right}
        </header>
      )}
      {children}
    </div>
  );
}

/** Full-height phone column used by the designed screens. */
export function Screen({ children, className = "" }: { children: ReactNode; className?: string }) {
  // Safe-area insets live on the outer box so each screen's own padding (className) still applies.
  return (
    <div className="mx-auto flex min-h-dvh max-w-[430px] flex-col pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-[env(safe-area-inset-top)]">
      <div className={`flex flex-grow flex-col ${className}`}>{children}</div>
    </div>
  );
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-[18px] border border-line bg-surface p-4 ${className}`}>{children}</section>;
}

// Each person gets one of the theme's five avatar colors, picked from their name so it never changes.
const AVATAR_BG = ["bg-avatar-1", "bg-avatar-2", "bg-avatar-3", "bg-avatar-4", "bg-avatar-5"];
function avatarBg(name: string): string {
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return AVATAR_BG[h % AVATAR_BG.length];
}

const AVATAR_PX = { sm: 32, md: 40, lg: 44, xl: 72 };

/** Their built face when they have one ("Build your face"), otherwise their initial. */
export function Avatar({
  name,
  face,
  size = "md",
  dark = false,
}: {
  name: string;
  face?: unknown;
  size?: "sm" | "md" | "lg" | "xl";
  dark?: boolean;
}) {
  const built = asFace(face);
  if (built) return <FaceSvg face={built} size={AVATAR_PX[size]} />;
  const s = { sm: "h-8 w-8 text-sm", md: "h-10 w-10 text-base", lg: "h-11 w-11 text-base", xl: "h-[72px] w-[72px] font-display text-[30px]" }[size];
  return (
    <div
      className={`flex shrink-0 items-center justify-center rounded-full font-bold ${s} ${dark ? "bg-done text-on-done" : `${avatarBg(name)} text-ink`}`}
      aria-hidden="true"
    >
      {initial(name)}
    </div>
  );
}

export function initial(name: string): string {
  return (name.trim()[0] ?? "?").toUpperCase();
}

export function Spinner({ label = "Loading…" }: { label?: string }) {
  return (
    <div className="flex min-h-[50dvh] items-center justify-center text-lg text-muted" role="status">
      {label}
    </div>
  );
}

export function ErrorBox({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-base text-red-800" role="alert">
      <p>{message}</p>
      {onRetry && (
        <button onClick={onRetry} className="mt-3 rounded-xl bg-red-700 px-4 py-2 font-semibold text-white">
          Try again
        </button>
      )}
    </div>
  );
}

export const inputCls =
  "h-[52px] w-full rounded-[14px] border border-field bg-surface px-4 text-[17px] text-ink placeholder:text-faint focus:border-ink focus:outline-none";
export const primaryBtn =
  "flex h-[52px] w-full items-center justify-center gap-2 rounded-[14px] bg-done px-5 text-base font-semibold text-on-done active:opacity-90 disabled:opacity-50";
export const secondaryBtn =
  "flex h-[52px] items-center justify-center gap-2 rounded-[14px] border border-field bg-surface px-4 text-[15px] font-semibold text-ink active:bg-chip disabled:opacity-50";
