import { useSyncExternalStore } from "react";

/** The looks from the "Appearance" design. Each person picks their own; it's saved on their device. */
export type Theme = "teal" | "blossom" | "mono";

export const THEMES: { id: Theme; name: string; desc: string; swatches: [string, string, string]; paper: string }[] = [
  { id: "teal", name: "Ocean teal", desc: "Cool and focused", swatches: ["#0B7285", "#99E9F2", "#ECF8F8"], paper: "#ECF8F8" },
  { id: "blossom", name: "Cherry blossom", desc: "Sweet and gentle", swatches: ["#C2255C", "#FFDEEB", "#FFF5F8"], paper: "#FFF5F8" },
  { id: "mono", name: "Black + white", desc: "Simple and classic", swatches: ["#111111", "#D9D9D9", "#FFFFFF"], paper: "#F5F5F5" },
];

const KEY = "theme"; // also read by the inline script in index.html, before first paint
const DEFAULT: Theme = "mono";
const listeners = new Set<() => void>();

function read(): Theme {
  try {
    const v = localStorage.getItem(KEY);
    return THEMES.some((t) => t.id === v) ? (v as Theme) : DEFAULT;
  } catch {
    return DEFAULT;
  }
}

let current: Theme = read();

function apply() {
  const root = document.documentElement;
  if (current === DEFAULT) delete root.dataset.theme;
  else root.dataset.theme = current;
  const paper = THEMES.find((t) => t.id === current)!.paper;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", paper);
}

export function setTheme(t: Theme) {
  current = t;
  try {
    localStorage.setItem(KEY, t);
  } catch {
    /* private mode: still applies for this visit */
  }
  apply();
  listeners.forEach((l) => l());
}

export function initTheme() {
  apply();
  // Picked in another tab.
  window.addEventListener("storage", (e) => {
    if (e.key !== KEY) return;
    current = read();
    apply();
    listeners.forEach((l) => l());
  });
}

export function useTheme(): Theme {
  return useSyncExternalStore(
    (cb) => (listeners.add(cb), () => listeners.delete(cb)),
    () => current,
    () => DEFAULT,
  );
}
