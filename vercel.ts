const configuredWorkerUrl = process.env.QP_WORKER_URL?.trim();
if (!configuredWorkerUrl) {
  throw new Error("Set QP_WORKER_URL to the public HTTPS URL of the Windows MT5 worker.");
}

const workerUrl = new URL(configuredWorkerUrl);
if (
  workerUrl.protocol !== "https:"
  || workerUrl.username
  || workerUrl.password
  || workerUrl.search
  || workerUrl.hash
) {
  throw new Error("QP_WORKER_URL must be an HTTPS URL without credentials, query, or fragment.");
}

const workerBaseUrl = workerUrl.toString().replace(/\/+$/, "");

export const config = {
  installCommand: "npm ci --prefix frontend",
  buildCommand: "npm run build --prefix frontend",
  outputDirectory: "frontend/dist",
  routes: [
    {
      src: "/api/(.*)",
      dest: `${workerBaseUrl}/api/$1`,
      transforms: [
        {
          type: "request.headers",
          op: "set",
          target: {
            key: "x-origin-secret",
          },
          args: "$QP_ORIGIN_SECRET",
          env: ["QP_ORIGIN_SECRET"],
        },
      ],
    },
    {
      src: "/ws",
      dest: `${workerBaseUrl}/ws`,
      transforms: [
        {
          type: "request.headers",
          op: "set",
          target: {
            key: "x-origin-secret",
          },
          args: "$QP_ORIGIN_SECRET",
          env: ["QP_ORIGIN_SECRET"],
        },
      ],
    },
    {
      handle: "filesystem",
    },
    {
      src: "/(.*)",
      dest: "/index.html",
    },
  ],
};
