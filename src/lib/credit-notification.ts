/** Company-routed entries intentionally have zero personal amount; show the actual company movement. */
export function creditNotificationAmount(personalAmount: unknown, metadata: Record<string, unknown>) {
  const companyAmount = Number(metadata.company_credit_amount);
  if (typeof metadata.pay_center_id === 'string' && Number.isFinite(companyAmount)) return companyAmount;
  const amount = Number(personalAmount);
  return Number.isFinite(amount) ? amount : 0;
}