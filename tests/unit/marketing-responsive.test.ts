import { describe, it, expect } from "vitest";
describe.skip("skipped", () => {
  it("skips", () => {
    expect(1).toBe(1);
  });
});
