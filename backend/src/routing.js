import { z } from "zod";
import { categories, Department } from "./models.js";
import { fail } from "./security.js";

const threshold = 0.7;
const prediction = z.object({
  category: z.enum(categories).nullable(),
  confidence: z.number().min(0).max(1),
});

export function priorityFor(text) {
  if (
    /\b(fraud(?:ulent)?|unauthori[sz]ed|hacked|account takeover|stolen)\b/i.test(
      text,
    )
  )
    return "Urgent";
  if (
    /\b(charged twice|double charge[d]?|duplicate charge|payment (failed|declined)|locked out|urgent|overdue)\b/i.test(
      text,
    )
  )
    return "High";
  if (/\b(feedback|suggestion|newsletter|review of)\b/i.test(text))
    return "Low";
  return "Normal";
}
export function mlClient(url, request = fetch) {
  async function call(path, options = {}) {
    const response = await request(url + path, {
      ...options,
      signal: AbortSignal.timeout(3500),
    });
    if (!response.ok) throw Error("ML response failed");
    return response.json();
  }
  async function classify({ subject, description }) {
    const text = subject + " " + description;
    const base = { priority: priorityFor(text), review: true };
    let result;
    try {
      result = prediction.parse(
        await call("/predict", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text }),
        }),
      );
    } catch {
      return { ...base, prediction: { reason: "unavailable" } };
    }
    if (!result.category || result.confidence < threshold)
      return { ...base, prediction: { ...result, reason: "uncertain" } };
    const team = await Department.findOne({ categories: result.category });
    if (!team)
      return { ...base, prediction: { ...result, reason: "unmapped" } };
    return {
      ...base,
      review: false,
      category: result.category,
      department: team._id,
      prediction: { ...result, reason: "automatic" },
    };
  }
  async function metrics() {
    try {
      return await call("/metrics");
    } catch {
      fail(
        503,
        "Model report unavailable. Start the trained classifier and refresh.",
      );
    }
  }
  return { classify, metrics };
}
