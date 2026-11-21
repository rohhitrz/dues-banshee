import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { ART } from "@/lib/landing-hero-3d/art";
import { LOOP_SECONDS, heroTimeline, loopPhase, type HeroFrame } from "@/lib/landing-hero-3d/timeline";

const EPS = 1e-6;

describe("loopPhase", () => {
  it("wraps a full loop to 0", () => {
    expect(LOOP_SECONDS).toBe(40);
    expect(loopPhase(40)).toBe(0);
    expect(loopPhase(0)).toBe(0);
    expect(loopPhase(20)).toBeCloseTo(0.5, 12);
  });

  it("maps negative times into [0, 1)", () => {
    const u = loopPhase(-1);
    expect(u).toBeGreaterThanOrEqual(0);
    expect(u).toBeLessThan(1);
    expect(u).toBeCloseTo(39 / 40, 12);
  });
});

describe("heroTimeline example table (design.md, Data Models)", () => {
  // [u, flare, turn, eye, ringStrength > 0 ?, resurrect, rise]
  const rows: Array<{ u: number; flare: number; turn: number; eye: number; ring: "zero" | "positive"; resurrect: number; rise: number }> = [
    { u: 0, flare: 0, turn: 0, eye: 0.4, ring: "zero", resurrect: 0, rise: 0 },
    { u: 0.55, flare: 0, turn: 0, eye: 0.4, ring: "zero", resurrect: 0, rise: 0 },
    { u: 0.62, flare: 1, turn: 1, eye: 2.0, ring: "positive", resurrect: 0, rise: 0 },
    { u: 0.75, flare: 0, turn: 0, eye: 0.4, ring: "zero", resurrect: 1, rise: 0.7 },
    { u: 0.99, flare: 0, turn: 0, eye: 0.4, ring: "zero", resurrect: 0, rise: 0 },
  ];

  for (const row of rows) {
    it(`matches the table at u = ${row.u}`, () => {
      const f = heroTimeline(row.u);
      expect(Math.abs(f.flare - row.flare)).toBeLessThan(EPS);
      expect(Math.abs(f.turn - row.turn)).toBeLessThan(EPS);
      expect(Math.abs(f.eye - row.eye)).toBeLessThan(EPS);
      expect(Math.abs(f.resurrect - row.resurrect)).toBeLessThan(EPS);
      expect(Math.abs(f.rise - row.rise)).toBeLessThan(EPS);
      if (row.ring === "positive") {
        expect(f.ringStrength).toBeGreaterThan(0);
        expect(f.ringRadius).toBeGreaterThan(0);
      } else {
        expect(Math.abs(f.ringStrength)).toBeLessThan(EPS);
      }
    });
  }
});

const phase = fc.double({ min: 0, max: 1 - 1e-9, noNaN: true });
const idlePhase = fc.oneof(
  fc.double({ min: 0, max: 0.55 - 1e-9, noNaN: true }),
  fc.double({ min: 0.95 + 1e-9, max: 1 - 1e-9, noNaN: true }),
);

// Feature: landing-hero-3d, Property 2: The loop has no seam and stays in range
describe("Property 2: The loop has no seam and stays in range", () => {
  it("keeps every channel in its range for any u in [0, 1)", () => {
    fc.assert(
      fc.property(phase, (u) => {
        const f = heroTimeline(u);
        expect(f.eye).toBeGreaterThanOrEqual(0.4 - EPS);
        expect(f.eye).toBeLessThanOrEqual(2.0 + EPS);
        for (const v of [f.turn, f.flare, f.resurrect, f.ringStrength]) {
          expect(v).toBeGreaterThanOrEqual(0);
          expect(v).toBeLessThanOrEqual(1 + EPS);
        }
        // rise: 0 .. 0.7 plus the easeOutBack overshoot (at most ~10 % for the standard constant)
        expect(f.rise).toBeGreaterThanOrEqual(-EPS);
        expect(f.rise).toBeLessThanOrEqual(0.7 * 1.2);
        expect(Math.abs(f.bob)).toBeLessThanOrEqual(0.03 + EPS);
        expect(f.ringRadius).toBeGreaterThanOrEqual(0);
        expect(f.ringRadius).toBeLessThanOrEqual(ART.ringMaxRadius + EPS);
        expect(Math.abs(f.sway.x)).toBeLessThanOrEqual(ART.sway.x + EPS);
        expect(Math.abs(f.sway.y)).toBeLessThanOrEqual(ART.sway.y + EPS);
        expect(f.driftAngle).toBeGreaterThanOrEqual(0);
        expect(f.driftAngle).toBeLessThan(2 * Math.PI + EPS);
        expect(f.u).toBeGreaterThanOrEqual(0);
        expect(f.u).toBeLessThan(1);
      }),
      { numRuns: 200 },
    );
  });

  it("has the same value at u = 0 and u → 1 for every channel", () => {
    const a = heroTimeline(0);
    const b = heroTimeline(1 - 1e-9);
    const scalar: Array<keyof HeroFrame> = [
      "bob",
      "flare",
      "turn",
      "eye",
      "ringRadius",
      "ringStrength",
      "resurrect",
      "rise",
    ];
    for (const k of scalar) {
      expect(Math.abs((a[k] as number) - (b[k] as number)), String(k)).toBeLessThan(EPS);
    }
    expect(Math.abs(a.sway.x - b.sway.x)).toBeLessThan(EPS);
    expect(Math.abs(a.sway.y - b.sway.y)).toBeLessThan(EPS);
    // driftAngle is an angle: 0 and ~2π are the same direction.
    expect(Math.abs(Math.cos(a.driftAngle) - Math.cos(b.driftAngle))).toBeLessThan(EPS);
    expect(Math.abs(Math.sin(a.driftAngle) - Math.sin(b.driftAngle))).toBeLessThan(EPS);
  });

  it("is idle for any u outside [0.55, 0.95]", () => {
    fc.assert(
      fc.property(idlePhase, (u) => {
        const f = heroTimeline(u);
        expect(f.flare).toBe(0);
        expect(f.turn).toBe(0);
        expect(f.ringStrength).toBe(0);
        expect(f.resurrect).toBe(0);
        expect(f.rise).toBe(0);
        expect(Math.abs(f.eye - 0.4)).toBeLessThan(EPS);
      }),
      { numRuns: 200 },
    );
  });
});
