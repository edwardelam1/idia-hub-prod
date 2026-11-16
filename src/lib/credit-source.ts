export type CreditSource = { pay_center_id?: string };
export type PayCenterOption = { id: string; business_id: string; name: string; balance: number; can_buy: boolean; can_spend: boolean };
export const eligibleCenters = (centers: PayCenterOption[], operation: "buy" | "spend") => centers.filter((p) => operation === "buy" ? p.can_buy : p.can_spend);
export const canCover = (balance: number, amount?: number) => amount === undefined || (Number.isFinite(amount) && amount >= 0 && balance >= amount);
export const PAID_FUNCTIONS = new Set(["marketplace-bundle-access", "synapse-controller", "best-friend-ai", "process-delt-transfer", "execute-hub-query", "settle-utility-balance", "feature-feed-session", "vulture-upload-payment"]);
type Prompt = (name: string, amount?: number) => Promise<CreditSource | null>;
let prompt: Prompt | undefined;
export function registerCreditPrompt(handler: Prompt) { prompt = handler; return () => { if (prompt === handler) prompt = undefined; }; }
export async function selectCreditSource(name: string, body: Record<string, unknown>): Promise<CreditSource | null> {
  if (!PAID_FUNCTIONS.has(name)) return {};
  if (!prompt) throw new Error("Credit payment selection is unavailable. Please reopen this page.");
  const raw = name === "feature-feed-session" ? 5 : name === "best-friend-ai" ? 1 : body.query_cost_credits ?? body.fixed_fee_cr;
  return prompt(name, typeof raw === "number" ? raw : undefined);
}