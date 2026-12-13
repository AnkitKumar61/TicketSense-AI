import express from "express";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import { ZodError } from "zod";
import { security, allow, fail } from "./security.js";
import { Department, categories } from "./models.js";
import { admin } from "./admin.js";
import { tickets } from "./tickets.js";

export function createApp({
  secret,
  classify = async () => ({ review: true }),
  metrics,
}) {
  const app = express();
  app.use(helmet(), express.json({ limit: "32kb" }), cookieParser());
  app.use(
    "/api",
    (req, res, next) => {
      res.set("Cache-Control", "no-store");
      if (
        req.method !== "GET" &&
        (!req.is("application/json") ||
          req.get("Sec-Fetch-Site") === "cross-site")
      )
        fail(403, "Same-site JSON requests only");
      next();
    },
    security(secret),
  );
  app.get("/api/departments", allow("agent", "admin"), async (req, res) =>
    res.json({
      categories,
      departments: await Department.find().sort({ name: 1 }),
    }),
  );
  app.use("/api/tickets", tickets(classify));
  app.use("/api/admin", admin);
  app.get("/api/admin/metrics", async (req, res) => {
    if (!metrics) fail(503, "Classifier unavailable");
    res.json(await metrics());
  });
  app.use((req, res) => fail(404, "Endpoint not found"));
  app.use((error, req, res, next) => {
    if (error instanceof ZodError)
      return res.status(400).json({ error: error.issues[0].message });
    if (error.code === 11000)
      return res
        .status(409)
        .json({
          error: "Email, department or category assignment already exists",
        });
    if (error.name === "VersionError")
      return res
        .status(409)
        .json({ error: "Ticket changed. Refresh and retry." });
    const status = error.status || 500;
    if (status === 500) console.error(error.name);
    res.status(status).json({
      error:
        status === 500
          ? "Unexpected server error"
          : error.type
            ? "Invalid request body"
            : error.message,
    });
  });
  return app;
}
