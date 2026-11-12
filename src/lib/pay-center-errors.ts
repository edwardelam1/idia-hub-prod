const MESSAGES: [string, string][] = [
  ["NOT_ORG_ADMIN", "Only an active Org Admin can manage pay centers."],
  ["DUPLICATE_NAME", "A pay center with that name already exists."],
  ["NAME_REQUIRED", "Give the pay center a name."],
  ["NAME_TOO_LONG", "Keep the name under 60 characters."],
  ["INSUFFICIENT_CENTRAL_FUNDS", "The central company wallet doesn't have enough credits."],
  ["INSUFFICIENT_PAY_CENTER_FUNDS", "This pay center doesn't have enough credits."],
  ["PAY_CENTER_INACTIVE", "That pay center is deactivated. Reactivate it first."],
  ["INVALID_AMOUNT", "Enter an amount greater than zero."],
  ["NOT_FOUND", "That pay center no longer exists."],
];
export function payCenterError(message: string): string {
  return MESSAGES.find(([code]) => message.includes(code))?.[1] ?? message;
}
