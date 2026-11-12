import { expect, test } from "bun:test";
import { payCenterError } from "../src/lib/pay-center-errors";
test("non-admins get the Org Admin message", () => {
  expect(payCenterError("NOT_ORG_ADMIN")).toBe("Only an active Org Admin can manage pay centers.");
});
test("deactivated pay centers explain reactivation", () => {
  expect(payCenterError("PAY_CENTER_INACTIVE")).toContain("Reactivate");
});
