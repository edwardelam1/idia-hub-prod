/** Catalog counts are purchase ceilings, never the default database page size. */
export function purchaseRecordCount(advertised: unknown, selected: number, partial: boolean): number {
  const count = Number(advertised);
  const target = partial ? selected : count;
  if (!Number.isSafeInteger(count) || count <= 0 || !Number.isSafeInteger(target) || target <= 0 || target > count) {
    throw new Error('This bundle has inconsistent record counts. Please refresh the catalog.');
  }
  return target;
}

export function boundedPage(offset: number, target: number): [number, number] {
  return [offset, Math.min(offset + 999, target - 1)];
}

export function requireExactInventory(ids: string[], target: number): string[] {
  const unique = [...new Set(ids)].slice(0, target);
  if (unique.length !== target) throw new Error('This bundle no longer contains its advertised records. No credits were charged; please refresh the catalog.');
  return unique;
}