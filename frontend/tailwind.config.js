/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: "#1C1B18", // text, primary buttons, "done"
        paper: "#F6F5F1", // page background
        line: "#E6E3DC", // card borders, progress track
        field: "#D9D5CC", // input / secondary button borders
        chip: "#EFEDE7", // avatars, pills
        well: "#E9E6DF", // segmented control track
        muted: "#5F5B53", // secondary text
        faint: "#6B675E", // tiny labels
        ring: "#CFCAC0", // missed-day outline
        ember: "#C2410C", // streaks, "not yet", nudges
      },
      fontFamily: {
        sans: ["Inter", "system-ui", "sans-serif"],
        display: ["'Space Grotesk'", "Inter", "sans-serif"],
      },
    },
  },
  plugins: [],
};
