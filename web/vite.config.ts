import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Hasil build (dist/) disajikan oleh service `api` (FastAPI), jadi satu domain dan tanpa CORS.
// Saat dev, panggilan /api diteruskan ke api lokal di port 8000.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      "/api": "http://localhost:8000",
    },
  },
});
