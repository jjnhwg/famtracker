/** @type {import('tailwindcss').Config} */
const token = (name) => `rgb(var(--${name}) / <alpha-value>)`; // values per look live in src/index.css

export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: token("ink"), // text
        paper: token("paper"), // page background
        surface: token("surface"), // cards, inputs, selected segment
        done: token("done"), // "done" fills, primary buttons, progress
        "on-done": token("on-done"), // text/icons on a done fill
        line: token("line"), // card borders, progress track
        field: token("field"), // input / secondary button borders
        chip: token("chip"), // soft fills, pills, pressed states
        well: token("well"), // segmented control track
        muted: token("muted"), // secondary text
        faint: token("faint"), // tiny labels, placeholders
        ring: token("ring"), // missed-day outline
        ember: token("ember"), // streaks, "not yet", nudges
        "avatar-1": token("avatar-1"),
        "avatar-2": token("avatar-2"),
        "avatar-3": token("avatar-3"),
        "avatar-4": token("avatar-4"),
        "avatar-5": token("avatar-5"),
      },
      fontFamily: {
        sans: ["Inter", "system-ui", "sans-serif"],
        display: ["var(--font-head)", "Inter", "sans-serif"],
      },
    },
  },
  plugins: [],
};
