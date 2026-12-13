import jwt from "jsonwebtoken";
import bcrypt from "bcrypt";
import { z } from "zod";
import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { User } from "./models.js";

export function fail(status, message) {
  throw Object.assign(new Error(message), { status });
}
export const identifier = z
  .string()
  .regex(/^[0-9a-f]{24}$/i, "Invalid identifier");
export const name = z.string().trim().min(2).max(60);
const credentials = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  password: z
    .string()
    .min(10)
    .refine((s) => Buffer.byteLength(s) <= 72, "Password exceeds 72 bytes"),
});
export const allow =
  (...roles) =>
  (req, res, next) => {
    if (!roles.includes(req.user.role)) fail(403, "Access denied");
    next();
  };
export function security(secret) {
  if (!secret || secret.length < 32)
    throw Error("Set JWT_SECRET to at least 32 random characters");
  const router = Router();
  const cookie = {
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.NODE_ENV === "production",
    path: "/api",
  };
  const limiter = rateLimit({
    windowMs: 900000,
    limit: 40,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: "Too many attempts. Try again later." },
  });
  function session(res, user, status = 200) {
    const token = jwt.sign({ v: user.version }, secret, {
      subject: String(user._id),
      expiresIn: "8h",
      algorithm: "HS256",
    });
    res
      .cookie("session", token, { ...cookie, maxAge: 28800000 })
      .status(status)
      .json({
        _id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        department: user.department,
      });
  }
  router.post("/register", limiter, async (req, res) => {
    const data = credentials.extend({ name }).strict().parse(req.body);
    data.password = await bcrypt.hash(data.password, 12);
    session(res, await User.create(data), 201);
  });
  router.post("/login", limiter, async (req, res) => {
    const data = credentials.strict().parse(req.body);
    const user = await User.findOne({ email: data.email }).select(
      "+password +version",
    );
    if (!user?.active || !(await bcrypt.compare(data.password, user.password)))
      fail(401, "Incorrect email or password");
    session(res, user);
  });
  router.use(async (req, res, next) => {
    let claims;
    try {
      claims = jwt.verify(req.cookies.session, secret, {
        algorithms: ["HS256"],
      });
    } catch {
      fail(401, "Sign in to continue");
    }
    req.user = await User.findOne({
      _id: claims.sub,
      active: true,
      version: claims.v,
    });
    if (!req.user) fail(401, "Session expired");
    next();
  });
  router.get("/me", (req, res) => res.json(req.user));
  router.post("/logout", async (req, res) => {
    await User.updateOne({ _id: req.user.id }, { $inc: { version: 1 } });
    res.clearCookie("session", cookie).sendStatus(204);
  });
  return router;
}
