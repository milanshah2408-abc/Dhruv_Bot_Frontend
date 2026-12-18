import { resolve } from "node:path";
import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, resolve(process.cwd(), ".."), "");
  const headers = env.QP_ORIGIN_SECRET
    ? { "x-origin-secret": env.QP_ORIGIN_SECRET }
    : {};

  return {
    plugins: [react()],
    server: {
      proxy: {
        "/api": {
          target: "http://127.0.0.1:8000",
          headers,
        },
        "/ws": {
          target: "ws://127.0.0.1:8000",
          ws: true,
          headers,
        },
      },
    },
  };
});
