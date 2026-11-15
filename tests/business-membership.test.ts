import { expect, test } from "bun:test";
import { businessRole, canManageBusiness, dashboardRole } from "../src/lib/business-membership";

test("active Org Admin membership grants business management independently of subscription", () => {
  const memberships = [{ business_id: "company", platform_role: "org_admin" }];
  expect(canManageBusiness(memberships)).toBe(true);
  expect(dashboardRole(businessRole(memberships))).toBe("organization-admin");
});
test("Team Leads may reach their team workspace", () => {
  expect(canManageBusiness([{ business_id: "company", platform_role: "team_lead" }])).toBe(true);
});
test("Team Members do not acquire business management", () => {
  expect(canManageBusiness([{ business_id: "company", platform_role: "team_member" }])).toBe(false);
});
test("internal C-suite and Enterprise tier are not business roles", () => {
  expect(canManageBusiness([{ business_id: "company", platform_role: "csuite" }])).toBe(false);
  expect(canManageBusiness([{ business_id: "company", platform_role: "enterprise" }])).toBe(false);
  expect(dashboardRole(businessRole([]))).toBe("team-member");
});