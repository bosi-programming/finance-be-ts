const CENTS_PER_UNIT = 100;

export function roundToCents(value: number): number {
  const rounded = Math.round(Math.abs(value) * CENTS_PER_UNIT) / CENTS_PER_UNIT;
  return value < 0 && rounded > 0 ? -rounded : rounded;
}
