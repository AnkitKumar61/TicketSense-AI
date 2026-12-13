import mongoose from "mongoose";
const { Schema, model } = mongoose;
const id = Schema.Types.ObjectId;
export const categories = [
  "ACCOUNT",
  "CANCEL",
  "CONTACT",
  "DELIVERY",
  "FEEDBACK",
  "INVOICE",
  "ORDER",
  "PAYMENT",
  "REFUND",
  "SHIPPING",
  "SUBSCRIPTION",
];
export const statuses = ["Open", "In progress", "Resolved"];
export const departments = {
  Billing: ["PAYMENT", "INVOICE", "REFUND", "CANCEL"],
  Accounts: ["ACCOUNT", "SUBSCRIPTION"],
  Fulfillment: ["ORDER", "DELIVERY", "SHIPPING"],
  "Customer care": ["CONTACT", "FEEDBACK"],
};
export const User = model(
  "User",
  new Schema(
    {
      name: String,
      email: { type: String, unique: true },
      password: { type: String, select: false },
      role: {
        type: String,
        default: "customer",
        enum: ["admin", "agent", "customer"],
      },
      department: { type: id, ref: "Department", default: null },
      active: { type: Boolean, default: true },
      version: { type: Number, default: 0, select: false },
    },
    { timestamps: true },
  ),
);
export const Department = model(
  "Department",
  new Schema(
    {
      name: { type: String, unique: true },
      categories: [{ type: String, enum: categories }],
    },
    { optimisticConcurrency: true },
  ).index(
    { categories: 1 },
    {
      unique: true,
      partialFilterExpression: { "categories.0": { $exists: true } },
    },
  ),
);
export const Ticket = model(
  "Ticket",
  new Schema(
    {
      code: { type: String, unique: true },
      subject: String,
      description: String,
      customer: { type: id, ref: "User", index: true },
      assignee: { type: id, ref: "User", default: null, index: true },
      department: { type: id, ref: "Department", default: null, index: true },
      status: { type: String, enum: statuses, default: "Open" },
      priority: {
        type: String,
        enum: ["Low", "Normal", "High", "Urgent"],
        default: "Normal",
      },
      category: { type: String, enum: categories, default: null },
      review: { type: Boolean, default: true },
      prediction: { category: String, confidence: Number, reason: String },
      corrections: [
        {
          previous: String,
          category: String,
          by: id,
          at: { type: Date, default: Date.now },
        },
      ],
      messages: [
        {
          by: id,
          name: String,
          role: String,
          text: String,
          at: { type: Date, default: Date.now },
        },
      ],
    },
    { timestamps: true, optimisticConcurrency: true },
  ),
);

export async function initialize() {
  await Promise.all([User.init(), Department.init(), Ticket.init()]);
  if (!(await Department.exists({}))) {
    await Department.insertMany(
      Object.entries(departments).map(([name, categories]) => ({
        name,
        categories,
      })),
    );
  }
}
