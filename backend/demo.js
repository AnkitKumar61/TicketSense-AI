// Start an isolated, disposable portfolio demo. Never connect to the user's MongoDB.
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { existsSync } from "node:fs";
import { createServer } from "node:net";
import { setTimeout as delay } from "node:timers/promises";
import { MongoMemoryServer } from "mongodb-memory-server";

if (!existsSync("../ml-service/model.joblib"))
  throw Error("Run python train.py in ml-service first.");
if (!existsSync("../frontend/node_modules/vite/bin/vite.js"))
  throw Error("Run npm ci in frontend first.");

const testing = process.argv.includes("--test");
const apiPort = Number(process.env.DEMO_API_PORT || (testing ? 4100 : 4000));
const mlPort = Number(process.env.DEMO_ML_PORT || (testing ? 8100 : 8000));
const webPort = Number(process.env.DEMO_WEB_PORT || (testing ? 5273 : 5173));
for (const port of [apiPort, mlPort, webPort]) {
  const probe = createServer().listen(port, "127.0.0.1");
  await once(probe, "listening");
  probe.close();
}
const db = await MongoMemoryServer.create({ binary: { version: "7.0.24" } });
const children = new Set();
let stopping = false;
async function stop(code) {
  if (stopping) return;
  stopping = true;
  for (const child of children) child.kill();
  await db.stop();
  process.exitCode = code;
}
process.on("SIGINT", () => stop(0));
process.on("SIGTERM", () => stop(0));
function start(cmd, args, cwd, env = {}, persistent = true) {
  const child = spawn(cmd, args, {
    cwd,
    stdio: "inherit",
    windowsHide: true,
    env: { ...process.env, ...env },
  });
  children.add(child);
  child.on("exit", (code) => {
    children.delete(child);
    if (persistent && !stopping) stop(code || 1);
  });
  child.on("error", (err) => {
    console.error(err.message);
    stop(1);
  });
  return child;
}
async function ready(url, expected) {
  for (let attempt = 0; attempt < 90 && !stopping; attempt++) {
    const res = await fetch(url, { signal: AbortSignal.timeout(1500) }).catch(
      () => null,
    );
    if (res?.status === expected) return;
    await delay(500);
  }
  throw Error("Could not start " + url);
}
try {
  const env = {
    PORT: String(apiPort),
    ML_URL: "http://127.0.0.1:" + mlPort,
    MONGODB_URI: db.getUri(),
    JWT_SECRET: randomBytes(32).toString("hex"),
    DEMO_PASSWORD: process.env.DEMO_PASSWORD || randomBytes(10).toString("hex"),
  };
  start(
    process.env.PYTHON || "python",
    ["-m", "uvicorn", "app:app", "--port", String(mlPort)],
    "../ml-service",
  );
  await ready(env.ML_URL + "/metrics", 200);
  const seed = start(process.execPath, ["src/seed.js"], ".", env, false);
  const [code] = await once(seed, "exit");
  if (code !== 0) throw Error("Demo seed failed");
  start(process.execPath, ["src/server.js"], ".", env);
  await ready("http://127.0.0.1:" + apiPort + "/api/me", 401);
  start(
    process.execPath,
    [
      "node_modules/vite/bin/vite.js",
      "--host",
      "127.0.0.1",
      "--port",
      String(webPort),
      "--strictPort",
    ],
    "../frontend",
    { API_PORT: String(apiPort) },
  );
  await ready("http://127.0.0.1:" + webPort, 200);
  if (testing) {
    const runner = start(
      process.execPath,
      ["node_modules/@playwright/test/cli.js", "test", "--reporter=list"],
      "../frontend",
      { DEMO_PASSWORD: env.DEMO_PASSWORD, DEMO_WEB_PORT: String(webPort) },
      false,
    );
    const [result] = await once(runner, "exit");
    await stop(result ?? 1);
  } else {
    console.log(
      "Open http://127.0.0.1:" +
        webPort +
        " and sign in as agent@example.test, admin@example.test or customer@example.test",
    );
    if (!process.env.DEMO_PASSWORD)
      console.log("Temporary demo password:", env.DEMO_PASSWORD);
    console.log("Ctrl+C stops all services and discards this demo database.");
  }
} catch (error) {
  console.error(error.message);
  await stop(1);
}
