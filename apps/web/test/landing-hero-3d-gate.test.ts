// landing-hero-3d task 3.1: the live-render gate (Requirements 2.1, 9.1).
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { MIN_LIVE_WIDTH, shouldRenderLive } from "@/lib/landing-hero-3d/gate";

describe("shouldRenderLive truth table", () => {
  it("is false without WebGL", () => {
    expect(shouldRenderLive({ webgl: false, reducedMotion: false, width: 1280 })).toBe(false);
  });

  it("is false under reduced motion", () => {
    expect(shouldRenderLive({ webgl: true, reducedMotion: true, width: 1280 })).toBe(false);
  });

  it("is false at width 767", () => {
    expect(shouldRenderLive({ webgl: true, reducedMotion: false, width: 767 })).toBe(false);
  });

  it("is true at width 768 with WebGL and no reduced motion", () => {
    expect(shouldRenderLive({ webgl: true, reducedMotion: false, width: 768 })).toBe(true);
  });

  it("uses 768 as the minimum width", () => {
    expect(MIN_LIVE_WIDTH).toBe(768);
  });
});

describe("shouldRenderLive properties", () => {
  // Feature: landing-hero-3d, Property 1: The gate is exactly the conjunction
  it("returns webgl && !reducedMotion && width >= 768", () => {
    // **Validates: Requirements 2.1, 9.1**
    fc.assert(
      fc.property(
        fc.boolean(),
        fc.boolean(),
        fc.integer({ min: 0, max: 4000 }),
        (webgl, reducedMotion, width) => {
          expect(shouldRenderLive({ webgl, reducedMotion, width })).toBe(
            webgl && !reducedMotion && width >= 768,
          );
        },
      ),
      { numRuns: 200 },
    );
  });
});
