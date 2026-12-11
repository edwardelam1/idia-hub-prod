// Virtuous Cycle impacts: tell data owners what kind of buyer used their data
// and what it could be used for. Never includes buyer names or IDs.
const INDUSTRY_USES: Array<[RegExp, string]> = [
  [/health|wellness|fitness/i, "Improving care, wellness programs and preventive health research"],
  [/r&d|scientific|research/i, "Scientific studies on activity, sleep and long-term wellbeing"],
  [/bank|financ/i, "Designing fairer health-aware insurance and financial wellness products"],
  [/saas/i, "Building health and productivity features in software products"],
  [/consult|professional/i, "Advising organizations on workforce wellbeing strategy"],
  [/government|policy|public/i, "Informing public health policy and community programs"],
  [/education/i, "Teaching and studying how lifestyle affects learning and health"],
  [/retail|grocer|e-commerce|consumer/i, "Shaping healthier products and in-store offerings"],
  [/food|dining|hospitality|beverage/i, "Creating better nutrition and menu choices"],
  [/automotive|transport|logistic|aviation|marine/i, "Improving driver and worker safety and fatigue management"],
  [/creator|media|publishing|entertainment/i, "Producing evidence-based health and lifestyle content"],
  [/insur/i, "Pricing wellness incentives and risk programs"],
  [/non-profit/i, "Funding and measuring community health initiatives"],
  [/energy|utilit|mining|extract|manufactur|construction/i, "Protecting worker health and safety on the job"],
];
const DEFAULT_USE = "Understanding population health and lifestyle trends";

export function potentialUses(industries: string[]): string[] {
  const uses = new Set<string>();
  for (const ind of industries) for (const [re, use] of INDUSTRY_USES) if (re.test(ind)) uses.add(use);
  if (uses.size === 0) uses.add(DEFAULT_USE);
  return [...uses];
}

export function impactSummary(buyerType: "business" | "individual", industries: string[], category: string): string {
  const who = buyerType === "business"
    ? (industries.length ? `A ${industries.slice(0, 2).join(" / ")} company` : "A company")
    : "An individual researcher";
  return `${who} used anonymized ${category} data you contributed.`;
}
