/** Called only after buyer authentication and server-side live catalog pricing. */
export function bundleChargeContract(price: number) {
  if (!Number.isFinite(price) || price <= 0) throw new Error('This selection has no valid purchasable price.');
  return { fixed_fee_cr: Math.round(price * 10000) / 10000 };
}