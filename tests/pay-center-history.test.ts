import { describe, expect, it } from "bun:test";
import { describePayCenterPermission } from "../src/lib/team-presentation";
const names = (id: string) => (id === "ap" ? "Accounts Payable" : undefined);
describe("pay center history", () => {
  it("both rights", () => expect(describePayCenterPermission('{"pay_center_id":"ap","can_buy":true,"can_spend":true}', names)).toBe("Accounts Payable: Buying & Spending"));
  it("spend only", () => expect(describePayCenterPermission('{"pay_center_id":"ap","can_buy":false,"can_spend":true}', names)).toBe("Accounts Payable: Spending only"));
  it("null is no access", () => expect(describePayCenterPermission(null, names)).toBe("No department access"));
  it("unknown center", () => expect(describePayCenterPermission('{"pay_center_id":"x","can_buy":true}', names)).toBe("Removed department: Buying only"));
});
