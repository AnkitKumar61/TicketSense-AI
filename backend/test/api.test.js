import { before, after, test } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import request from "supertest";
import { MongoMemoryServer } from "mongodb-memory-server";
import bcrypt from "bcrypt";
import { createApp } from "../src/app.js";
import { initialize, User, Department, Ticket } from "../src/models.js";
import { randomBytes } from "node:crypto";

const app = createApp({ secret: randomBytes(32).toString("hex") });
const db = await MongoMemoryServer.create({ binary: { version: "7.0.24" } });
const customer = request.agent(app),
  agent = request.agent(app),
  admin = request.agent(app);
const password = randomBytes(18).toString("hex");
const login = { email: "test@example.test", password };
before(async () => {
  await mongoose.connect(db.getUri());
  await initialize();
  const hash = await bcrypt.hash(password, 4);
  const department = await Department.findOne({ name: "Billing" });
  for (const [role, client] of [
    ["agent", agent],
    ["admin", admin],
  ]) {
    const email = role + "@example.test";
    await User.create({
      name: role,
      email,
      password: hash,
      role,
      department: role === "agent" ? department.id : null,
    });
    await client.post("/api/login").send({ email, password }).expect(200);
  }
  await customer
    .post("/api/register")
    .send({ ...login, name: "Tester" })
    .expect(201);
});
after(async () => {
  await mongoose.disconnect();
  await db.stop();
});

test("access control, validation and credential handling", async () => {
  await request(app).get("/api/tickets").expect(401);
  await request(app)
    .post("/api/register")
    .send({ ...login, name: "Bad", role: "admin" })
    .expect(400);
  await request(app)
    .post("/api/login")
    .send({ ...login, password: password + "x" })
    .expect(401);
  await customer.get("/api/admin/users").expect(403);
  await agent.get("/api/admin/metrics").expect(403);
  const { body } = await admin.get("/api/admin/users").expect(200);
  assert.ok(body.every((user) => !user.password));
  await customer.post("/api/tickets").send({ subject: "x" }).expect(400);
});
test("ticket privacy, review, correction, reply, resolution and reopening", async () => {
  const { body } = await customer
    .post("/api/tickets")
    .send({ subject: "Refund", description: "Where is my refund?" })
    .expect(201);
  const path = "/api/tickets/" + body._id;
  const other = request.agent(app);
  await other
    .post("/api/register")
    .send({ name: "Other", email: "other@example.test", password })
    .expect(201);
  await other.get(path).expect(404);
  await other
    .post(path + "/messages")
    .send({ text: "intrusion" })
    .expect(404);
  await customer.patch(path).send({ claim: true }).expect(403);
  await agent.patch(path).send({ claim: true }).expect(200);
  await agent.patch(path).send({ status: "Resolved" }).expect(409);
  await agent.patch(path).send({ category: "REFUND" }).expect(200);
  assert.equal((await Ticket.findById(body._id)).corrections.length, 1);
  await agent
    .post(path + "/messages")
    .send({ text: "Processed." })
    .expect(201);
  await agent.patch(path).send({ status: "Resolved" }).expect(200);
  const ticket = (await customer.get(path)).body;
  assert.equal(ticket.messages[0].text, "Processed.");
  assert.equal(ticket.status, "Resolved");
  assert.equal(ticket.corrections, undefined);
  await customer
    .post(path + "/messages")
    .send({ text: "Still waiting" })
    .expect(201);
  assert.equal((await agent.get(path)).body.status, "Open");
  await agent.patch(path).send({ category: "ORDER" }).expect(200);
  await agent.get(path).expect(404);
  await admin.get("/api/admin/analytics").expect(200);
});
test("two agents cannot claim the same review", async () => {
  const other = request.agent(app);
  const email = "second-agent@example.test";
  const department = await Department.findOne({ name: "Billing" });
  await User.create({
    email,
    name: "Second agent",
    password: await bcrypt.hash(password, 4),
    role: "agent",
    department: department.id,
  });
  await other.post("/api/login").send({ email, password }).expect(200);
  const { body } = await customer
    .post("/api/tickets")
    .send({ subject: "Duplicate charge", description: "Can someone help me?" })
    .expect(201);
  const path = "/api/tickets/" + body._id;
  const results = await Promise.all(
    [agent, other].map((client) => client.patch(path).send({ claim: true })),
  );
  assert.equal(results.filter((r) => r.status === 200).length, 1);
  assert.equal(results.filter((r) => [404, 409].includes(r.status)).length, 1);
  const loser = results[0].status === 200 ? other : agent;
  await loser.get(path).expect(404);
});
test("department mapping conflicts and disabled sessions", async () => {
  await admin
    .post("/api/admin/departments")
    .send({ name: "Conflict", categories: ["ORDER"] })
    .expect(409);
  const user = (await agent.get("/api/me")).body;
  await admin
    .patch("/api/admin/users/" + user._id)
    .send({ role: "agent", active: false, department: user.department })
    .expect(200);
  await agent.get("/api/me").expect(401);
  await customer.post("/api/logout").send({}).expect(204);
  await customer.get("/api/me").expect(401);
});
