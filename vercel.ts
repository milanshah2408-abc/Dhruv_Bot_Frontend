import { deploymentEnv, routes, type VercelConfig } from "@vercel/config/v1";

const workerBaseUrl = deploymentEnv("QP_WORKER_URL");

export const config: VercelConfig = {
  installCommand: "npm ci && npm ci --prefix frontend",
  buildCommand: "npm run build --prefix frontend",
  outputDirectory: "frontend/dist",
  routes: [
    routes.rewrite("/api/(.*)", `${workerBaseUrl}/api/$1`, {
      requestHeaders: {
        "x-origin-secret": deploymentEnv("QP_ORIGIN_SECRET"),
      },
    }),
    routes.rewrite("/ws", `${workerBaseUrl}/ws`, {
      requestHeaders: {
        "x-origin-secret": deploymentEnv("QP_ORIGIN_SECRET"),
      },
    }),
    {
      handle: "filesystem",
    },
    {
      src: "/(.*)",
      dest: "/index.html",
    },
  ],
};
