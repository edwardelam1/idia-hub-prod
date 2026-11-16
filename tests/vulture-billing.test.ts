import { describe, expect, test } from "bun:test";
import { uploadPayment, vultureBalance } from "../supabase/functions/_shared/vulture-billing";
describe("Vulture wallet attribution", () => {
  test("automated legacy uploads use company reserve", () => {
    expect(uploadPayment("owner/cjis/2026-11-16/capture.json")).toEqual({ source: "company", payCenterId: null });
  });
  test("personal upload choice survives storage-trigger dispatch", () => {
    expect(uploadPayment("owner/cjis/billing-personal/capture.json")).toEqual({ source: "personal", payCenterId: null });
  });
  test("department choice survives dispatch", () => {
    const id = "3b93d152-0000-4000-8000-000000000001";
    expect(uploadPayment(`owner/standard/billing-paycenter-${id}/capture.json`)).toEqual({ source: "pay_center", payCenterId: id });
    expect(() => uploadPayment("owner/cjis/billing-paycenter-invalid/file.json")).toThrow();
  });
  test("missing business fails closed", async () => {
    await expect(vultureBalance({}, "owner", null, { source: "company", payCenterId: null })).rejects.toThrow();
  });
  test("server authorization failure never becomes a balance", async () => {
    await expect(vultureBalance({ rpc: async () => ({ error: { message: "NOT_AUTHORIZED_FOR_PAY_CENTER" } }) }, "owner", "business", { source: "pay_center", payCenterId: "department" })).rejects.toThrow("NOT_AUTHORIZED_FOR_PAY_CENTER");
  });
  test("department authorization uses the exact business, user and spend source", async () => {
    let received: unknown;
    const balance = await vultureBalance({ rpc: async (name: string, args: unknown) => { received = { name, args }; return { data: 50, error: null }; } }, "employee", "company", { source: "pay_center", payCenterId: "department" });
    expect(received).toEqual({ name: "vulture_wallet_balance", args: { _user_id: "employee", _business_id: "company", _source: "pay_center", _pay_center_id: "department" } });
    expect(balance).toBe(50);
  });
});