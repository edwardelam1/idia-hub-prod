import { describe, expect, test } from "bun:test";
import { HOW_TO_GUIDES, shouldShowWelcome, WELCOME_KEY } from "../src/content/how-to";

describe("how-to guides", () => {
  test("credits guide comes first and every tool has docs", () => {
    expect(HOW_TO_GUIDES[0].slug).toBe("synapse-credits");
    expect(HOW_TO_GUIDES.map((g) => g.slug)).toContain("best-friend");
    for (const g of HOW_TO_GUIDES) expect(g.docs.length).toBeGreaterThan(0);
  });
  test("welcome shows only until dismissed", () => {
    expect(shouldShowWelcome({ getItem: () => null })).toBe(true);
    expect(shouldShowWelcome({ getItem: (k) => (k === WELCOME_KEY ? "done" : null) })).toBe(false);
  });
});
