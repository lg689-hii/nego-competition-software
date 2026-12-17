import { spawn } from "node:child_process";

// Exercise the same Worker, assets and Durable Objects locally as in deployment.
const port = process.env.PORT || "3000";
const backend = process.env.API_PORT || "3100";
const env = {
  ...process.env,
  ACCORD_DEMO: "1",
  XDG_CONFIG_HOME: process.cwd() + "/.wrangler/config",
  WRANGLER_LOG_PATH: ".wrangler/logs/",
  WRANGLER_SEND_METRICS: "false",
};
const origin = "http://127.0.0.1:" + backend;
const api = spawn(
  "python3",
  [
    "-m",
    "uvicorn",
    "server:app",
    "--host",
    "127.0.0.1",
    "--port",
    backend,
    "--no-access-log",
  ],
  { stdio: "inherit", env },
);
let worker;
function stop(code) {
  if (!api.killed) api.kill();
  if (worker && !worker.killed) worker.kill();
  process.exitCode = code || 0;
}
for (const s of ["SIGINT", "SIGTERM"]) process.on(s, () => stop(0));
api.on("exit", (code) => stop(code));
for (let i = 0; i < 100 && api.exitCode === null; i++) {
  try {
    if ((await fetch(origin + "/")).ok) break;
  } catch {}
  await new Promise((resolve) => setTimeout(resolve, 150));
}
if (api.exitCode === null) {
  worker = spawn(
    "wrangler",
    [
      "dev",
      "--local",
      "--ip",
      "127.0.0.1",
      "--port",
      port,
      "--var",
      "ACCORD_ORIGIN:" + origin,
      "--var",
      "LOCAL_DEV:true",
      "--no-show-interactive-dev-session",
    ],
    { stdio: "inherit", env },
  );
  worker.on("exit", (code) => stop(code));
}
