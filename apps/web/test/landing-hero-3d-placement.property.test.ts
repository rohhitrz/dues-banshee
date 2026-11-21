// Property test for the landing hero placement (landing-hero-3d, Property 3).
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { ART } from "../lib/landing-hero-3d/art";
import {
  BANSHEE_BAND,
  bansheeAnchor,
  inBansheeBand,
  inPath,
  layoutGraveyard,
  screenX,
  type Layout,
} from "../lib/landing-hero-3d/placement";

const ASPECTS = [1.2, 16 / 9, 2.6] as const;
const seeds = fc.integer({ min: 0, max: 2 ** 32 - 1 });

/** Every sightline rule of Requirement 5.10 for one layout. */
function sightlineViolations(layout: Layout): string[] {
  const out: string[] = [];
  const { graves, heroTombstone } = layout;
  if (graves.length < ART.graveCount.min || graves.length > ART.graveCount.max) {
    out.push(`grave count ${graves.length}`);
  }
  for (const [i, g] of graves.entries()) {
    if (inPath(g.x, ART.graveHalfWidth)) out.push(`grave ${i} in path (x=${g.x})`);
    for (const a of ASPECTS) {
      if (inBansheeBand(g.x, ART.graveHalfWidth, g.z, a)) {
        out.push(`grave ${i} in Banshee band at aspect ${a} (x=${g.x}, z=${g.z})`);
      }
    }
  }
  const hw = ART.heroTombstoneHalfWidth;
  if (inPath(heroTombstone.x, hw)) out.push(`hero tombstone in path (x=${heroTombstone.x})`);
  for (const a of ASPECTS) {
    if (inBansheeBand(heroTombstone.x, hw, heroTombstone.z, a)) {
      out.push(`hero tombstone in Banshee band at aspect ${a}`);
    }
  }
  return out;
}

describe("landing hero placement", () => {
  it("Property 3: Placement is deterministic and keeps the sightlines clear", () => {
    // Feature: landing-hero-3d, Property 3: Placement is deterministic and keeps the sightlines clear
    // **Validates: Requirements 5.5, 5.10, 9.2**
    fc.assert(
      fc.property(seeds, (seed) => {
        const layout = layoutGraveyard(seed);
        expect(layoutGraveyard(seed)).toEqual(layout);
        expect(sightlineViolations(layout)).toEqual([]);
      }),
      { numRuns: 200 },
    );
  });

  it("ART.seed gives a deterministic layout with clear sightlines", () => {
    // **Validates: Requirements 5.5, 5.10, 9.2**
    const layout = layoutGraveyard(ART.seed);
    expect(layoutGraveyard(ART.seed)).toEqual(layout);
    expect(layout.graves.length).toBeGreaterThanOrEqual(20);
    expect(layout.graves.length).toBeLessThanOrEqual(30);
    expect(sightlineViolations(layout)).toEqual([]);
  });

  it("different seeds give different layouts", () => {
    expect(layoutGraveyard(1)).not.toEqual(layoutGraveyard(2));
  });

  it("the Banshee anchor stands at her screen x, inside her own band", () => {
    for (const a of ASPECTS) {
      const anchor = bansheeAnchor(a);
      expect(screenX(anchor.x, anchor.z, a)).toBeCloseTo(ART.bansheeScreenX, 9);
      expect(ART.bansheeScreenX).toBeGreaterThan(BANSHEE_BAND.min);
      expect(ART.bansheeScreenX).toBeLessThan(BANSHEE_BAND.max);
    }
  });
});
