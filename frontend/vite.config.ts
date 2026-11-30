import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// In dev, /api/* is proxied to the Check-In API (docker compose publishes it on
// :8001) with the /api prefix stripped, so the site and API share one origin
// and the login cookies just work.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    host: true, // reachable from your phone on the same Wi-Fi
    proxy: {
      "/api": {
        target: process.env.VITE_API_PROXY ?? "http://localhost:8001",
        rewrite: (path) => path.replace(/^\/api/, ""),
      },
    },
  },
});
