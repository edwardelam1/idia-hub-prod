export interface BusinessMembership {
  business_id: string;
  platform_role: string;
}

/** Presentation only: mutations always enforce employee authority on the server. */
export function businessRole(memberships: BusinessMembership[]): string {
  for (const role of ["org_admin", "team_lead", "team_member"]) {
    if (memberships.some((membership) => membership.platform_role === role)) return role;
  }
  return "team_member";
}

export function canManageBusiness(memberships: BusinessMembership[]): boolean {
  return memberships.some(({ platform_role }) => platform_role === "org_admin" || platform_role === "team_lead");
}

export function dashboardRole(role: string): string {
  return ({ org_admin: "organization-admin", team_lead: "team-lead", team_member: "team-member" } as Record<string, string>)[role] ?? "team-member";
}