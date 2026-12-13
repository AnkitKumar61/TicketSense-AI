import mongoose from "mongoose";
import bcrypt from "bcrypt";
import { mlClient } from "./routing.js";
const { classify } = mlClient(process.env.ML_URL || "http://127.0.0.1:8000");
import { initialize, Department, Ticket, User } from "./models.js";
const { MONGODB_URI, DEMO_PASSWORD } = process.env;
if (
  process.env.NODE_ENV === "production" ||
  !DEMO_PASSWORD ||
  DEMO_PASSWORD.length < 10 ||
  Buffer.byteLength(DEMO_PASSWORD) > 72
)
  throw Error(
    "Set a local DEMO_PASSWORD (10–72 bytes). Demo seeding is disabled in production.",
  );
await mongoose.connect(MONGODB_URI);
await initialize();
if (await User.exists({}))
  throw Error("Seed requires an empty users collection");
const billing = await Department.findOne({ name: "Billing" });
const password = await bcrypt.hash(DEMO_PASSWORD, 12);
const [agent, admin, ...customers] = await User.create(
  [
    ["Maya Ellis", "agent", "agent"],
    ["Leo Martin", "admin", "admin"],
    ["Nina Patel", "customer", "customer"],
    ["Oliver Grant", "oliver", "customer"],
    ["Sofia Nguyen", "sofia", "customer"],
    ["Jack Chen", "jack", "customer"],
    ["Eva Hill", "eva", "customer"],
  ].map(([name, alias, role]) => ({
    name,
    email: alias + "@example.test",
    password,
    role,
    department: role === "agent" ? billing._id : null,
  })),
);
const examples = [
  [
    "Charged twice for my order",
    "Hi, I noticed two charges of $84.00 for the same order on my bank statement this morning. I only placed one order yesterday. Could you check what happened and help me get the extra charge reversed?",
    "PAYMENT",
    "High",
  ],
  [
    "Missing invoice for November",
    "Could you send me the invoice for my November purchase? I need a PDF for my expense report.",
    "INVOICE",
    "Normal",
  ],
  [
    "Refund still pending",
    "My return was approved last week. When will the refund reach my bank account?",
    "REFUND",
    "Normal",
  ],
  [
    "Can someone check this?",
    "I tried the steps you sent yesterday and I am still stuck. Can someone look into it for me?",
    null,
    "Normal",
  ],
  [
    "Payment declined at checkout",
    "My card keeps getting declined when I try to pay for the order. Can I use another payment method?",
    "PAYMENT",
    "High",
  ],
  [
    "Cancellation fee question",
    "How much is the cancellation fee if I cancel before my package ships?",
    "CANCEL",
    "Low",
  ],
  [
    "Update my billing details",
    "My company has moved and I need to update the address on my next invoice.",
    "INVOICE",
    "Normal",
  ],
  [
    "Receipt for annual purchase",
    "Please send a copy of my invoice from last month.",
    "INVOICE",
    "Low",
  ],
  [
    "Refund for returned item",
    "I need a refund for an item that arrived damaged.",
    "REFUND",
    "Normal",
  ],
  [
    "Where is my delivery?",
    "How long will my delivery take to reach me?",
    "DELIVERY",
    "Normal",
  ],
  [
    "Change my email",
    "How do I change the email address on my account?",
    "ACCOUNT",
    "Normal",
  ],
  [
    "Card payment failed",
    "Payment failed twice. Can you check my card payment?",
    "PAYMENT",
    "High",
  ],
];
for (const [
  i,
  [subject, description, category, priority],
] of examples.entries()) {
  const customer = customers[i % customers.length];
  const department = category
    ? await Department.findOne({ categories: category })
    : null;
  const time = new Date(
    Date.now() -
      [4, 17, 36, 52, 84, 165, 248, 600, 1440, 1620, 1710, 2880][i] * 60000,
  );
  const resolved = [7, 8, 9, 10, 11].includes(i);
  const answered = resolved || i === 2;
  const route = await classify({ subject, description });
  await Ticket.create({
    code: String(1048 - i),
    subject,
    description,
    category,
    priority,
    department: department?._id,
    customer: customer.id,
    assignee:
      department?.equals(billing) && ![4, 5].includes(i) ? agent.id : null,
    status: resolved ? "Resolved" : answered ? "In progress" : "Open",
    review: !category,
    prediction: route.prediction,
    // Open the demo with a live, pre-claimed classification for agent review.
    ...(i === 0
      ? {
          category: null,
          department: null,
          ...route,
          assignee:
            route.review || billing._id.equals(route.department)
              ? agent.id
              : null,
        }
      : {}),
    createdAt: time,
    updatedAt: time,
    messages: answered
      ? [
          {
            by: admin.id,
            name: admin.name,
            role: "admin",
            at: time,
            text: resolved
              ? "We've taken care of your request. Reply here if you need any further help."
              : "Your return has been received. I’ll check with the payments team and follow up here.",
          },
        ]
      : [],
  });
}
await mongoose.disconnect();
console.log("Created demo users and tickets");
