/**
 * Tools act only for the account that owns the API key. Returns null when the
 * arguments name a different account; otherwise the arguments with it filled in.
 */
export function scopeToAccount(
  rawArgs: Record<string, unknown>,
  cleanArgs: Record<string, unknown>,
  accountId: string,
): Record<string, unknown> | null {
  // Compare the raw value: sanitizing can rewrite digits inside an id.
  if (rawArgs.user_id !== undefined && rawArgs.user_id !== accountId) return null;
  return { ...cleanArgs, user_id: accountId };
}
