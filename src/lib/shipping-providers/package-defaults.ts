/** Envelope de camiseta usado na geração da etiqueta (cm). */
export const DEFAULT_PACKAGE_CM = {
  height: 2,
  width: 32,
  length: 40,
} as const;

export function packageWeightKg(weightKg: number): number {
  return Math.max(0.1, Math.min(30, Math.round(weightKg * 100) / 100));
}
