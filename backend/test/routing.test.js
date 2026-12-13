import test from "node:test";
import assert from "node:assert/strict";
import { mlClient, priorityFor } from "../src/routing.js";
import { Department } from "../src/models.js";
const ticket = {
  subject: "Charged twice",
  description: "I see two payments for the same purchase",
};
test("priority rules run in descending severity", () => {
  assert.equal(priorityFor("feedback about an unauthorized charge"), "Urgent");
  assert.equal(priorityFor("payment failed"), "High");
  assert.equal(priorityFor("Newsletter"), "Low");
  assert.equal(priorityFor("Refund"), "Normal");
});
test("low scores, malformed responses, missing routes and failures enter review", async (t) => {
  t.mock.method(Department, "findOne", async () => null);
  for (const [value, reason] of [
    [{ category: "PAYMENT", confidence: 0.69 }, "uncertain"],
    [{ category: "PAYMENT", confidence: 0.99 }, "unmapped"],
    [{ category: "INVALID", confidence: 1 }, "unavailable"],
    [null, "unavailable"],
  ]) {
    const client = mlClient("http://test", async () => {
      if (!value) throw Error();
      return Response.json(value);
    });
    const route = await client.classify(ticket);
    assert.equal(route.review, true);
    assert.equal(route.priority, "High");
    assert.equal(route.prediction.reason, reason);
    assert.ok(!route.department);
  }
});
test("threshold is inclusive and a matched team receives the ticket", async (t) => {
  t.mock.method(Department, "findOne", async ({ categories }) =>
    categories === "PAYMENT" ? { _id: "billing" } : null,
  );
  const client = mlClient("http://test", async () =>
    Response.json({ category: "PAYMENT", confidence: 0.7 }),
  );
  const result = await client.classify(ticket);
  assert.equal(result.review, false);
  assert.equal(result.department, "billing");
});
