import { describe, expect, test } from "bun:test";
import { accessStatusDate, formatIdiaKey, IDIA_KEY_RE } from "../src/lib/team-presentation";

describe("IDIA KEY entry", () => {
  test("inserts 8-4-4-4-12 dashes automatically", () => {
    expect(formatIdiaKey("12345678123412341234123456789ABC")).toEqual({ value: "12345678-1234-1234-1234-123456789abc", invalid: false });
  });
  test("accepts a pasted dashed key with whitespace", () => {
    expect(formatIdiaKey(" 12345678-1234-1234-1234-123456789abc ").invalid).toBe(false);
  });
  test("does not silently accept invalid characters or extra digits", () => {
    expect(formatIdiaKey("12345678123412341234123456789abcZ").invalid).toBe(true);
    expect(formatIdiaKey("12345678123412341234123456789abc0").invalid).toBe(true);
  });
  test("an incomplete key cannot pass validation", () => {
    expect(IDIA_KEY_RE.test(formatIdiaKey("123456781234").value)).toBe(false);
  });
});
describe("Access dates", () => {
  test("uses most recent matching grant rather than onboarding", () => {
    expect(accessStatusDate("active", "2026-11-01T00:00:00Z", [
      { action: "grant", field: "status", new_value: "active", created_at: "2026-11-12T15:10:00Z" },
      { action: "revoke", field: "status", new_value: "suspended", created_at: "2026-11-11T00:00:00Z" },
    ])).toBe("2026-11-12T15:10:00Z");
  });
  test("uses original creation time for initially active employees", () => {
    expect(accessStatusDate("active", "2026-11-12T15:10:00Z", [])).toBe("2026-11-12T15:10:00Z");
  });
  test("never fabricates a revocation date from creation", () => {
    expect(accessStatusDate("suspended", "2026-11-12T15:10:00Z", [])).toBeNull();
  });
});