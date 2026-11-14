export const IDIA_KEY_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function formatIdiaKey(input: string) {
  const cleaned = input.trim();
  const hex = cleaned.replace(/[^0-9a-f]/gi, "").slice(0, 32).toLowerCase();
  const value = [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20, 32)].filter(Boolean).join("-");
  return { value, invalid: /[^0-9a-f\s-]/i.test(cleaned) || cleaned.replace(/[\s-]/g, "").length > 32 };
}

export interface StatusChange { action: string; field: string | null; new_value: string | null; created_at: string }
export function accessStatusDate(status: string, createdAt: string, history: StatusChange[]) {
  const matching = history.filter(c => (c.action === "grant" || c.action === "revoke" || c.field === "status") &&
    (status === "active" ? c.new_value === "active" : c.new_value === status));
  const latest = matching.sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
  return latest?.created_at ?? (status === "active" ? createdAt : null);
}

export function formatAccessDate(value: string | null | undefined) {
  if (!value) return "Date unavailable";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Date unavailable";
  return `${date.toLocaleDateString("en-US", { month: "2-digit", day: "2-digit", year: "numeric" })} @ ${date.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}`;
}
export interface PayCenterPermission { pay_center_id?: string; can_buy?: boolean; can_spend?: boolean }
export function describePayCenterPermission(raw: string | null, centerName: (id: string) => string | undefined) {
  if (raw == null) return "No department access";
  let p: PayCenterPermission;
  try { p = JSON.parse(raw); } catch { return raw; }
  const name = (p.pay_center_id && centerName(p.pay_center_id)) || "Removed department";
  const rights = p.can_buy && p.can_spend ? "Buying & Spending" : p.can_buy ? "Buying only" : p.can_spend ? "Spending only" : "No access";
  return `${name}: ${rights}`;
}
