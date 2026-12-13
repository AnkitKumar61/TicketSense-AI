import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";

if (!process.env.DEMO_PASSWORD) process.loadEnvFile("../backend/.env");
const button = (page, name) => page.getByRole("button", { name, exact: true });
async function login(page, role) {
  await page.goto("/");
  await page.getByLabel("Email address").fill(role + "@example.test");
  await page.getByLabel("Password").fill(process.env.DEMO_PASSWORD);
  await button(page, "Sign in").click();
  await expect(page.locator(".ticket").first()).toBeVisible();
}
async function capture(page, file) {
  await page.evaluate(() => document.fonts.ready);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  if (process.env.CAPTURE_DEMO === "1")
    await page.screenshot({
      path: "../docs/" + file + ".png",
      animations: "disabled",
    });
}
test("agent queue, search, review and responsive details", async ({ page }) => {
  await login(page, "agent");
  await page
    .getByText("Charged twice for my order", { exact: true })
    .first()
    .click();
  await expect(page.locator(".conversation h2")).toHaveText(
    "Charged twice for my order",
  );
  await expect(page.getByText("Prediction confidence")).toBeVisible();
  await capture(page, "inbox");
  const search = page.getByRole("searchbox");
  await search.fill("impossible-no-match");
  await expect(page.getByText("No matching tickets")).toBeVisible();
  await search.clear();
  await button(page, "Review").click();
  await expect(page.locator(".ticket").first()).toContainText("Needs review");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator(".ticket").first().click();
  await expect(page.locator(".conversation")).toBeVisible();
  await capture(page, "mobile");
  await button(page, "Details").click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await button(page, "Close").click();
  await button(page, "Back to tickets").click();
  await expect(search).toBeVisible();
  await page.setViewportSize({ width: 1366, height: 850 });
  await page.getByLabel("Routing category").selectOption("PAYMENT");
  await button(page, "Confirm & route").click();
  await expect(page.getByText("Category confirmed and routed")).toBeVisible();
  await button(page, "Mine").click();
  await expect(page.getByText("Last reviewed", { exact: false })).toBeVisible();
  await expect(page.locator("dd").first()).toHaveText("Billing");
});
test("admin charts, report, people and department forms", async ({ page }) => {
  await login(page, "admin");
  await button(page, "Analytics").click();
  await expect(page.locator(".recharts-bar-rectangle").first()).toBeVisible();
  await page.waitForTimeout(1800);
  await capture(page, "analytics");
  await button(page, "Model").click();
  await expect(page.locator(".matrix tbody tr")).toHaveCount(11);
  await capture(page, "model");
  await button(page, "People").click();
  await page
    .getByRole("row")
    .filter({ hasText: "Maya Ellis" })
    .getByText("Edit")
    .click();
  await expect(page.getByLabel("Role")).toHaveValue("agent");
  await button(page, "Close").click();
  await button(page, "Departments").click();
  await button(page, "Department").click();
  await expect(page.getByLabel("Department name")).toBeVisible();
  await page
    .getByLabel("Department name")
    .fill("Escalations " + randomUUID().slice(0, 6));
  await button(page, "Save changes").click();
  await expect(page.getByText("Saved changes")).toBeVisible();
});
test("register, submit, classify, claim, correct, reply and resolve", async ({
  page,
  browser,
}) => {
  const nonce = randomUUID().slice(0, 8);
  const subject = "Need a refund " + nonce;
  await page.goto("/");
  await button(page, "Create account").click();
  await page.getByLabel("Full name").fill("Demo Customer");
  await page.getByLabel("Email address").fill(nonce + "@example.test");
  await page.getByLabel("Password").fill(randomUUID());
  await button(page, "Create account").click();
  await button(page, "New ticket").click();
  await page.getByLabel("Subject").fill(subject);
  await page
    .getByLabel("Description")
    .fill("I need a refund for my purchase. How do I get a refund?");
  await button(page, "Submit ticket").click();
  await expect(page.locator(".conversation h2")).toHaveText(subject);
  const agent = await browser.newPage({
    baseURL: new URL(page.url()).origin,
    viewport: { width: 1366, height: 850 },
  });
  await login(agent, "agent");
  await agent.getByRole("searchbox").fill(nonce);
  await agent.locator(".ticket").click();
  await expect(agent.getByText("Prediction confidence")).toBeVisible();
  await expect(agent.getByLabel("Routing category")).toHaveValue("REFUND");
  await button(agent, "Assign to me").click();
  await agent.getByLabel("Routing category").selectOption("PAYMENT");
  await button(agent, "Save correction").click();
  await expect(agent.getByText(/Last reviewed/)).toBeVisible();
  await agent.locator("#reply").fill("Your request has been processed.");
  await button(agent, "Send reply").click();
  await expect(agent.locator("article")).toHaveCount(2);
  await agent.getByLabel("Ticket status").selectOption("Resolved");
  await expect(agent.getByText("Status updated")).toBeVisible();
  await agent.close();
  await button(page, "Refresh tickets").click();
  await button(page, "Resolved").click();
  await expect(
    page.getByText("Your request has been processed."),
  ).toBeVisible();
  await button(page, "Sign out").click();
  await expect(button(page, "Sign in")).toBeVisible();
});
