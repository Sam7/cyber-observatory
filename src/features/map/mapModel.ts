/** The pilot can filter only the two countries with explicitly described coverage. */
export type PilotCountry = string;
export function selectableCountry(value: unknown): string | null {
  return typeof value === 'string' && /^[A-Z]{3}$/.test(value) && value !== 'ALL' ? value : null;
}
/** A point that hits distinct regions must not select one arbitrarily. */
export function resolveRegionHit(values: unknown[], allowed: readonly string[]): { code: string | null; ambiguous: boolean } {
  const codes = [...new Set(values.filter((value): value is string => typeof value === 'string' && allowed.includes(value)))];
  return { code: codes.length === 1 ? codes[0] : null, ambiguous: codes.length > 1 };
}
export const camera: Record<string, { center: [number, number]; zoom: number }> = {
  AUS: { center: [137, -27], zoom: 1.7 },
  NZL: { center: [171, -41], zoom: 2.5 },
  ALL: { center: [150, -30], zoom: 0.65 },
};
