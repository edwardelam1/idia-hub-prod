import { expect, test } from "bun:test";
import { eligibleCenters, canCover, registerCreditPrompt, selectCreditSource } from "../src/lib/credit-source";
import { companyCreditMetadata } from "../supabase/functions/_shared/company-credit-source";
const centers = [
  { id: "finance", business_id: "company", name: "Finance", balance: 100, can_buy: true, can_spend: false },
  { id: "research", business_id: "company", name: "Research", balance: 20, can_buy: true, can_spend: true },
];
test("buy permission supports multiple departments independently of spend permission", () => {
  expect(eligibleCenters(centers, "buy").map((p) => p.id)).toEqual(["finance", "research"]);
});
test("spend selection excludes buy-only departments", () => {
  expect(eligibleCenters(centers, "spend").map((p) => p.id)).toEqual(["research"]);
});
test("insufficient department funds cannot cover a transaction", () => {
  expect(canCover(20, 21)).toBe(false); expect(canCover(20, 20)).toBe(true);
});
test("each transaction requests its own source and cancellation remains cancellation", async () => {
  let count = 0;
  const unregister = registerCreditPrompt(async () => { count++; return count === 1 ? { pay_center_id: "research" } : null; });
  expect(await selectCreditSource("marketplace-bundle-access", {})).toEqual({ pay_center_id: "research" });
  expect(await selectCreditSource("marketplace-bundle-access", {})).toBeNull(); expect(count).toBe(2); unregister();
});
test("company ledger metadata retains the exact signed amount", () => {
  const key = "df9d2157-e202-4623-b811-b094836d5eeb";
  expect(companyCreditMetadata(key, -5)).toEqual({ pay_center_id: key, company_credit_amount: -5 });
  expect(companyCreditMetadata(undefined, 5)).toEqual({});
  expect(() => companyCreditMetadata("forged", 5)).toThrow();
});