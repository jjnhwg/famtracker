// The little doodle face from the "Build your face" design: a colored circle,
// a white head, and a pick of hair, glasses, face extras and a hat.
// Option names match the API (services/checkin-api/app/schemas/faces.py).

export interface FaceSpec {
  hair: string;
  hairColor: string;
  glasses: string;
  extra: string;
  hat: string;
  bg: string;
}

type Part = { id: string; label: string; d: string; fill: string; back?: string };

const INK = "#2E2012";

export const HAIR: Part[] = [
  { id: "short", label: "Short", back: "", d: "M16 28C16 19 21 16 28 16C35 16 40 19 40 28C36 23 20 23 16 28Z", fill: "hair" },
  { id: "spiky", label: "Spiky", back: "", d: "M16 28L18 17L22 21L25 13L29 20L33 13L35 21L39 17L40 28C35 23 21 23 16 28Z", fill: "hair" },
  { id: "long", label: "Long", back: "M15 47C12 29 16 15 28 15C40 15 44 29 41 47Z", d: "M17 28C20 20 31 18 39 27C33 24 24 23 17 28Z", fill: "hair" },
  { id: "bun", label: "Bun", back: "M23 15a5 5 0 1 0 10 0a5 5 0 1 0 -10 0Z", d: "M16 29C16 21 21 18 28 18C35 18 40 21 40 29C36 24 20 24 16 29Z", fill: "hair" },
  {
    id: "curly",
    label: "Curly",
    back: "",
    d: "M15 29C13 26 15 22 18 22C17 18 21 16 24 17C25 14 31 14 32 17C35 16 39 18 38 22C41 22 43 26 41 29C37 25 19 25 15 29Z",
    fill: "hair",
  },
  { id: "bald", label: "Bald", back: "", d: "", fill: "hair" },
];

export const HAIR_COLORS: { id: string; label: string; hex: string }[] = [
  { id: "black", label: "Black", hex: "#2E2012" },
  { id: "brown", label: "Brown", hex: "#7A4A2A" },
  { id: "blonde", label: "Blonde", hex: "#D9A441" },
  { id: "red", label: "Red", hex: "#B4441F" },
  { id: "gray", label: "Gray", hex: "#9A948C" },
];

export const GLASSES: Part[] = [
  { id: "none", label: "None", d: "", fill: "none" },
  {
    id: "round",
    label: "Round",
    d: "M20.4 31a3.6 3.6 0 1 0 7.2 0a3.6 3.6 0 1 0 -7.2 0ZM28.4 31a3.6 3.6 0 1 0 7.2 0a3.6 3.6 0 1 0 -7.2 0ZM27.6 31H28.4",
    fill: "none",
  },
  { id: "square", label: "Square", d: "M20 28h7v6h-7zM29 28h7v6h-7zM27 31h2", fill: "none" },
  { id: "shades", label: "Shades", d: "M19.5 28.5h8l-1 5.5h-6zM28.5 28.5h8l-1 5.5h-6zM27.5 30h1", fill: INK },
];

export const EXTRAS: Part[] = [
  { id: "none", label: "None", d: "", fill: "none" },
  { id: "mustache", label: "Mustache", d: "M23 36Q28 33 33 36Q28 37.6 23 36Z", fill: "hair" },
  { id: "beard", label: "Beard", d: "M16.5 33C17 41 22 43.5 28 43.5C34 43.5 39 41 39.5 33C37 37 34 38.5 28 38.5C22 38.5 19 37 16.5 33Z", fill: "hair" },
  {
    id: "freckles",
    label: "Freckles",
    d: "M19.5 34a0.9 0.9 0 1 0 1.8 0a0.9 0.9 0 1 0 -1.8 0ZM21.3 36.3a0.9 0.9 0 1 0 1.8 0a0.9 0.9 0 1 0 -1.8 0ZM34.7 34a0.9 0.9 0 1 0 1.8 0a0.9 0.9 0 1 0 -1.8 0ZM32.9 36.3a0.9 0.9 0 1 0 1.8 0a0.9 0.9 0 1 0 -1.8 0Z",
    fill: "#C2410C",
  },
];

export const HATS: Part[] = [
  { id: "none", label: "None", d: "", fill: "none" },
  { id: "cap", label: "Cap", d: "M16 26C16 17 21 14 28 14C35 14 40 17 40 26ZM16 24H47C47 27 45 28 41 28H16Z", fill: "#E8590C" },
  {
    id: "beanie",
    label: "Beanie",
    d: "M16 25C16 16 21 13 28 13C35 13 40 16 40 25ZM15 23H41V28H15ZM25.5 11a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0 -5 0Z",
    fill: "#7048E8",
  },
];

export const BACKGROUNDS: { id: string; label: string; hex: string }[] = [
  { id: "peach", label: "Peach", hex: "#FFD8A8" },
  { id: "pink", label: "Pink", hex: "#FFC9E3" },
  { id: "lilac", label: "Lilac", hex: "#D0BFFF" },
  { id: "sky", label: "Sky", hex: "#A5D8FF" },
  { id: "mint", label: "Mint", hex: "#B2F2BB" },
  { id: "butter", label: "Butter", hex: "#FFF3BF" },
  { id: "teal", label: "Teal", hex: "#0B7285" },
  { id: "orange", label: "Orange", hex: "#E8590C" },
];

/** What "Build your face" starts from before you've saved one. */
export const DEFAULT_FACE: FaceSpec = { hair: "spiky", hairColor: "black", glasses: "none", extra: "none", hat: "none", bg: "teal" };

function pick<T extends { id: string }>(list: T[], id: string | undefined, fallback: string): T {
  return list.find((o) => o.id === id) ?? list.find((o) => o.id === fallback)!;
}

/** Reads a saved face, filling anything unknown (an older or newer app) with defaults. */
export function asFace(raw: unknown): FaceSpec | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Partial<Record<keyof FaceSpec, unknown>>;
  const s = (k: keyof FaceSpec) => (typeof r[k] === "string" ? (r[k] as string) : DEFAULT_FACE[k]);
  return { hair: s("hair"), hairColor: s("hairColor"), glasses: s("glasses"), extra: s("extra"), hat: s("hat"), bg: s("bg") };
}

/** The face as an SVG (56×56 drawing, scaled to `size`). Decorative unless given a label. */
export function FaceSvg({ face, size = 56, label, className }: { face: FaceSpec; size?: number; label?: string; className?: string }) {
  const hair = pick(HAIR, face.hair, DEFAULT_FACE.hair);
  const hairHex = pick(HAIR_COLORS, face.hairColor, DEFAULT_FACE.hairColor).hex;
  const glasses = pick(GLASSES, face.glasses, "none");
  const extra = pick(EXTRAS, face.extra, "none");
  const hat = pick(HATS, face.hat, "none");
  const bg = pick(BACKGROUNDS, face.bg, DEFAULT_FACE.bg).hex;
  const fillOf = (p: Part) => (p.fill === "hair" ? hairHex : p.fill);
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 56 56"
      className={`shrink-0 ${className ?? ""}`}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <circle cx="28" cy="28" r="28" fill={bg} />
      {hair.back && <path d={hair.back} fill={hairHex} />}
      <circle cx="28" cy="31" r="12" fill="#FFFFFF" stroke={INK} strokeWidth="2" />
      {hair.d && <path d={hair.d} fill={hairHex} />}
      {hat.d && <path d={hat.d} fill={hat.fill} />}
      <circle cx="24" cy="31" r="1.6" fill={INK} />
      <circle cx="32" cy="31" r="1.6" fill={INK} />
      {glasses.d && <path d={glasses.d} fill={glasses.fill} stroke={INK} strokeWidth="1.6" strokeLinejoin="round" />}
      <path d="M24 35.5Q28 39 32 35.5" fill="none" stroke={INK} strokeWidth="1.8" strokeLinecap="round" />
      {extra.d && <path d={extra.d} fill={fillOf(extra)} />}
    </svg>
  );
}
