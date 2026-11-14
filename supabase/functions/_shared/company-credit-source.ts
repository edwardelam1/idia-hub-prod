export function companyCreditMetadata(payCenterId: unknown, amount: number) {
  if (payCenterId === undefined || payCenterId === null) return {};
  if (typeof payCenterId !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(payCenterId)) throw new Error("Invalid pay center");
  if (!Number.isFinite(amount) || amount === 0) throw new Error("Invalid company credit amount");
  return { pay_center_id: payCenterId, company_credit_amount: amount };
}