import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { impactSummary, potentialUses } from "./virtuous-cycle.ts";
Deno.test("healthcare buyer maps to care use", () => {
  assertEquals(potentialUses(["Healthcare"]), ["Improving care, wellness programs and preventive health research"]);
});
Deno.test("unknown industry falls back", () => {
  assertEquals(potentialUses([]), ["Understanding population health and lifestyle trends"]);
});
Deno.test("individual buyer summary names no one", () => {
  assertEquals(impactSummary("individual", [], "health"), "An individual researcher used anonymized health data you contributed.");
});
