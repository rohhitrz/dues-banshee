/**
 * Dev-only loop freeze for checkpoint screenshots (landing-hero-3d, Requirement 7).
 * `/landing?heroT=<0..1>` holds the Loop_Phase at that value outside production.
 */

export const FREEZE_PARAM = "heroT";

/**
 * Frozen Loop_Phase from `?heroT`, or null. Ignored when isProduction.
 * Returns null when the parameter is missing or empty, not a finite number,
 * or outside [0, 1]. A value of 1 maps to 0 (the same frame of the loop).
 */
export function parseHeroT(search: string, isProduction: boolean): number | null {
  if (isProduction) return null;
  const raw = new URLSearchParams(search).get(FREEZE_PARAM);
  if (raw === null || raw.trim() === "") return null;
  const value = Number(raw);
  if (!Number.isFinite(value) || value < 0 || value > 1) return null;
  return value === 1 ? 0 : value;
}
