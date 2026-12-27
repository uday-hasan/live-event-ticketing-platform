import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import tailwindcss from "@tailwindcss/vite";
const target = process.env.VITE_PROXY_TARGET || "http://localhost:5000";
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    proxy: {
      "/api": { target },
      "/ws": { target, ws: true },
    },
  },
});
