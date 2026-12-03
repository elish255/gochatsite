import { describe, expect, it } from "vitest";
import { nextHomeMediaIndex } from "../lib/home-media-rotation";

describe("nextHomeMediaIndex", () => {
  it("moves to the next item and wraps back to the first", () => {
    expect(nextHomeMediaIndex(0, 3)).toBe(1);
    expect(nextHomeMediaIndex(1, 3)).toBe(2);
    expect(nextHomeMediaIndex(2, 3)).toBe(0);
  });

  it("stays at zero when there is no media", () => {
    expect(nextHomeMediaIndex(0, 0)).toBe(0);
  });
});
