import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { resolveCaller } from "../_shared/edge-guard.ts";
import { TOOL_ROUTES } from "../_shared/edge-map.ts";
import { scopeToAccount } from "./account-scope.ts";

const OWNER = "3f0c2a1e-5b7d-4c8a-9e21-0a1b2c3d4e5f";
const OTHER = "aaaaaaaa-5b7d-4c8a-9e21-0a1b2c3d4e5f";

Deno.test("an API key acts only for its own account", () => {
  assertEquals(scopeToAccount({ user_id: OTHER }, { user_id: OTHER }, OWNER), null);
  assertEquals(scopeToAccount({ user_id: OWNER, a: 1 }, { user_id: "<x>", a: 1 }, OWNER), { user_id: OWNER, a: 1 });
  assertEquals(scopeToAccount({ a: 1 }, { a: 1 }, OWNER), { user_id: OWNER, a: 1 });
});

Deno.test("no outside tool reaches the payout service", () => {
  assertEquals(Object.values(TOOL_ROUTES).some((r) => r.fn.includes("settlement")), false);
});

Deno.test("relayed calls carry the account's authority, not the service's", async () => {
  Deno.env.set("IDIA_SECRET_KEY", "test-service-key");
  const call = (account?: string) => new Request("https://x.test", {
    headers: { Authorization: "Bearer test-service-key", ...(account !== undefined ? { "x-idia-user-id": account } : {}) },
  });
  assertEquals(await resolveCaller(call(OWNER), "t", { allowPlainUsers: true }), { kind: "user", userId: OWNER });
  assertEquals(await resolveCaller(call(OWNER), "t"), null);
  assertEquals(await resolveCaller(call("not-an-id"), "t", { allowPlainUsers: true }), null);
  assertEquals(await resolveCaller(call(), "t"), { kind: "service" });
});
