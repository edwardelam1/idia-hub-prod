import { expect, test } from 'bun:test';
import { serviceHandoffHeaders } from '../supabase/functions/_shared/service-handoff';

test('trusted bundle handoff uses one matching service credential in both headers', () => {
  const headers = serviceHandoffHeaders('test-only-service-key');
  expect(headers.Authorization).toBe('Bearer test-only-service-key');
  expect(headers.apikey).toBe('test-only-service-key');
  expect(headers.Authorization.slice(7)).toBe(headers.apikey);
});

test('missing service credentials fail before sending a purchase', () => {
  expect(() => serviceHandoffHeaders('')).toThrow('Service authentication is not configured.');
  expect(() => serviceHandoffHeaders('   ')).toThrow('Service authentication is not configured.');
});