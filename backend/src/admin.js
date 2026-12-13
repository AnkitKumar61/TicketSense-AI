import { Router } from "express";
import { z } from "zod";
import { allow, fail, identifier, name } from "./security.js";
import { Department, Ticket, User, categories } from "./models.js";

export const admin = Router();
admin.use(allow("admin"));
admin.get("/users", async (req, res) =>
  res.json(await User.find().sort({ name: 1 })),
);
admin.patch("/users/:id", async (req, res) => {
  const id = identifier.parse(req.params.id);
  if (req.user._id.equals(id)) fail(409, "You cannot change your own access");
  const data = z
    .object({
      role: z.enum(["admin", "agent", "customer"]),
      active: z.boolean(),
      department: identifier.nullable(),
    })
    .strict()
    .parse(req.body);
  if (data.role !== "agent") data.department = null;
  else if (
    !data.department ||
    !(await Department.exists({ _id: data.department }))
  )
    fail(400, "Choose an existing department");
  const user = await User.findByIdAndUpdate(
    id,
    { $set: data, $inc: { version: 1 } },
    { returnDocument: "after" },
  );
  if (!user) fail(404, "User not found");
  const stale = { assignee: id };
  if (user.active && user.role === "agent")
    Object.assign(stale, {
      review: false,
      department: { $ne: user.department },
    });
  await Ticket.updateMany(stale, {
    $set: { assignee: null },
    $inc: { __v: 1 },
  });
  res.json(user);
});
const department = z
  .object({
    name,
    categories: z.array(z.enum(categories)).max(categories.length),
  })
  .strict();
async function saveDepartment(req, res) {
  const data = department.parse(req.body);
  const id = req.params.id && identifier.parse(req.params.id);
  const doc = id ? await Department.findById(id) : new Department();
  if (!doc) fail(404, "Department not found");
  if (
    await Department.exists({
      _id: { $ne: doc._id },
      categories: { $in: data.categories },
    })
  )
    fail(409, "Remove these categories from the other department first");
  doc.name = data.name;
  doc.categories = [...new Set(data.categories)];
  res.status(id ? 200 : 201).json(await doc.save());
}
admin.post("/departments", saveDepartment);
admin.patch("/departments/:id", saveDepartment);

admin.get("/analytics", async (req, res) => {
  const [report] = await Ticket.aggregate([
    {
      $facet: {
        categories: [
          { $group: { _id: "$category", count: { $sum: 1 } } },
          { $sort: { count: -1 } },
        ],
        workload: [
          { $match: { status: { $ne: "Resolved" } } },
          { $group: { _id: "$department", count: { $sum: 1 } } },
        ],
        status: [{ $group: { _id: "$status", count: { $sum: 1 } } }],
        review: [{ $match: { review: true } }, { $count: "count" }],
        corrections: [{ $unwind: "$corrections" }, { $count: "count" }],
      },
    },
  ]);
  res.json(report);
});
