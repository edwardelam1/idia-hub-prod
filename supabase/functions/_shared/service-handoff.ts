// Server-only: gateway and controller must receive the same service credential.
export function serviceHandoffHeaders(serviceKey: string): Record<string, string> {
  if (!serviceKey.trim()) throw new Error('Service authentication is not configured.');
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${serviceKey}`,
    apikey: serviceKey,
  };
}