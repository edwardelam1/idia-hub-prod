export type VulturePayment = { source: "personal" | "company" | "pay_center"; payCenterId: string | null };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function uploadPayment(path: string): VulturePayment {
  const segment = path.split("/")[2];
  if (segment === "billing-personal") return { source: "personal", payCenterId: null };
  if (segment?.startsWith("billing-paycenter-")) {
    const id = segment.slice("billing-paycenter-".length);
    if (!UUID.test(id)) throw new Error("Invalid pay center.");
    return { source: "pay_center", payCenterId: id };
  }
  return { source: "company", payCenterId: null };
}
export async function vultureBalance(client: any, userId: string, businessId: string | null, payment: VulturePayment) {
  if (!businessId) throw new Error("An active provisioned business is required.");
  const { data, error } = await client.rpc("vulture_wallet_balance", {
    _user_id: userId, _business_id: businessId, _source: payment.source, _pay_center_id: payment.payCenterId,
  });
  if (error) throw new Error(error.message);
  return Number(data ?? 0);
}