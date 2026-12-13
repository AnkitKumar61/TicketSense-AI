import { randomBytes } from "node:crypto";
import { Router } from "express";
import { z } from "zod";
import { Ticket, Department, statuses, categories } from "./models.js";
import { allow, fail, identifier } from "./security.js";

const staff = allow("agent", "admin");
const text = z.string().trim().min(1).max(5000);
const people = [
  { path: "customer", select: "name email" },
  { path: "assignee", select: "name" },
];
function scope(user) {
  if (user.role === "customer") return { customer: user._id };
  if (user.role === "admin") return {};
  return {
    $or: [
      { assignee: user._id },
      { assignee: null, department: user.department },
      { assignee: null, review: true },
    ],
  };
}
function present(doc, user) {
  const value = doc.toObject();
  if (user.role === "customer") {
    delete value.corrections;
    delete value.prediction;
    delete value.review;
  }
  return value;
}
export function tickets(classify) {
  const router = Router();
  router.get("/", async (req, res) => {
    const results = await Ticket.find(scope(req.user))
      .sort({ updatedAt: -1 })
      .select("-messages -corrections -description")
      .populate(people);
    res.json(results.map((t) => present(t, req.user)));
  });
  router.post("/", allow("customer"), async (req, res) => {
    const data = z
      .object({ subject: text.min(3).max(140), description: text.min(8) })
      .strict()
      .parse(req.body);
    const routing = await classify(data);
    const ticket = await Ticket.create({
      ...data,
      ...routing,
      customer: req.user.id,
      code: randomBytes(4).toString("hex").toUpperCase(),
    });
    res.status(201).json(present(ticket, req.user));
  });
  router.use("/:id", async (req, res, next) => {
    const doc = await Ticket.findOne({
      ...scope(req.user),
      _id: identifier.parse(req.params.id),
    });
    if (!doc) fail(404, "Ticket unavailable");
    req.ticket = doc;
    next();
  });
  router.get("/:id", async (req, res) =>
    res.json(present(await req.ticket.populate(people), req.user)),
  );
  // Optimistic concurrency prevents two agents claiming the same unassigned ticket.
  router.patch("/:id", staff, async (req, res) => {
    const { ticket, user } = req;
    const change = z
      .object({
        claim: z.literal(true).optional(),
        status: z.enum(statuses).optional(),
        category: z.enum(categories).optional(),
      })
      .strict()
      .refine((v) => Object.keys(v).length === 1, "Choose one change")
      .parse(req.body);
    if (change.claim) {
      if (ticket.assignee || user.role !== "agent")
        fail(409, "Ticket cannot be claimed");
      ticket.assignee = user._id;
    } else {
      if (!ticket.assignee && user.role === "agent")
        fail(409, "Claim the ticket first");
      if (change.status) {
        if (ticket.review && change.status === "Resolved")
          fail(409, "Confirm a category before resolving");
        ticket.status = change.status;
      } else {
        const dept = await Department.findOne({ categories: change.category });
        if (!dept) fail(409, "An administrator must map this category first");
        ticket.corrections.push({
          previous: ticket.category,
          category: change.category,
          by: user._id,
        });
        if (
          !ticket.department?.equals(dept._id) &&
          !user.department?.equals(dept._id)
        )
          ticket.assignee = null;
        Object.assign(ticket, {
          category: change.category,
          department: dept._id,
          review: false,
        });
      }
    }
    await ticket.save();
    res.json(present(ticket, user));
  });
  router.post("/:id/messages", async (req, res) => {
    const { user, ticket } = req;
    if (user.role === "agent" && !ticket.assignee)
      fail(409, "Claim the ticket first");
    const message = z.object({ text }).strict().parse(req.body);
    ticket.messages.push({
      ...message,
      by: user.id,
      name: user.name,
      role: user.role,
    });
    if (user.role === "customer") ticket.status = "Open";
    else if (ticket.status === "Open") ticket.status = "In progress";
    await ticket.save();
    res.status(201).json(present(ticket, user));
  });
  return router;
}
