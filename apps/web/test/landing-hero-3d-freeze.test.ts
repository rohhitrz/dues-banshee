// landing-hero-3d task 3.1: the dev-only loop freeze (Requirements 7.1, 7.2, 7.3, 9.1).
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { FREEZE_PARAM, parseHeroT } from "@/lib/landing-hero-3d/freeze";

const DEV = false;
const PROD = true;

function search(value: string): string {
  return `?${new URLSearchParams({ [FREEZE_PARAM]: value }).toString()}`;
}

describe("parseHeroT examples", () => {
  it("returns the phase for ?heroT=0.62 in dev", () => {
    expect(parseHeroT("?heroT=0.62", DEV)).toBe(0.62);
  });

  it("ignores ?heroT=0.62 in production", () => {
    expect(parseHeroT("?heroT=0.62", PROD)).toBeNull();
  });

  it("maps ?heroT=1 to 0", () => {
    expect(parseHeroT("?heroT=1", DEV)).toBe(0);
  });

  it("accepts the bounds 0 and 0.99", () => {
    expect(parseHeroT("?heroT=0", DEV)).toBe(0);
    expect(parseHeroT("?heroT=0.99", DEV)).toBe(0.99);
  });

  it.each(["abc", "1.5", "-0.1", "", "  ", "NaN", "Infinity"])("returns null for %j", (value) => {
    expect(parseHeroT(search(value), DEV)).toBeNull();
  });

  it("returns null when the parameter is missing", () => {
    expect(parseHeroT("", DEV)).toBeNull();
    expect(parseHeroT("?other=0.5", DEV)).toBeNull();
  });
});

describe("parseHeroT properties", () => {
  const anyValue = fc.oneof(
    fc.string(),
    fc.double({ noNaN: false }).map(String),
    fc.double({ min: 0, max: 1, noNaN: true }).map(String),
    fc.constantFrom("0", "1", "0.5", "1.0000001", "-0", "1e0", "0x1", ""),
  );

  // Feature: landing-hero-3d, Property 4: The freeze is dev-only and bounded
  it("is null in production and bounded to [0, 1) in dev", () => {
    // **Validates: Requirements 7.1, 7.2, 7.3, 9.1**
    fc.assert(
      fc.property(anyValue, (value) => {
        expect(parseHeroT(search(value), PROD)).toBeNull();

        const n = Number(value);
        const valid = value.trim() !== "" && Number.isFinite(n) && n >= 0 && n <= 1;
        const result = parseHeroT(search(value), DEV);
        if (!valid) {
          expect(result).toBeNull();
        } else {
          expect(result).toBe(n === 1 ? 0 : n);
          expect(result).toBeGreaterThanOrEqual(0);
          expect(result).toBeLessThan(1);
        }
      }),
      { numRuns: 300 },
    );
  });
});
