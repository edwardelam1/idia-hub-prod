/** Keyed, receipt-specific labels prevent identity guessing and cross-purchase linking. */
export async function subjectLabel(receiptId: string, ownerId: string | null | undefined, secret: string): Promise<string | null> {
  if (!ownerId) return null;
  if (!secret) throw new Error('Subject privacy configuration unavailable.');
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const signature = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(JSON.stringify([receiptId, ownerId])));
  return `SUBJ_${Array.from(new Uint8Array(signature)).map(v => v.toString(16).padStart(2, '0')).join('')}`;
}