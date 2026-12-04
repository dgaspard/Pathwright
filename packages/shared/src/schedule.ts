// Pure date/duration helpers (unit tested with Vitest).

export function addDays(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function daysBetween(fromIso: string, toIso: string): number {
  return Math.round((Date.parse(`${toIso}T00:00:00Z`) - Date.parse(`${fromIso}T00:00:00Z`)) / 86_400_000);
}

/**
 * Split `totalDays` into integer chunks proportional to `weights`.
 * Every chunk is at least 1 day and the chunks always sum to `totalDays`.
 */
export function splitDuration(totalDays: number, weights: number[]): number[] {
  if (weights.length === 0) return [];
  if (totalDays < weights.length) throw new RangeError('totalDays must be >= number of chunks');
  const sum = weights.reduce((a, b) => a + b, 0);
  const chunks = weights.map((w) => Math.max(1, Math.floor((totalDays * w) / sum)));
  let diff = totalDays - chunks.reduce((a, b) => a + b, 0);
  // Give the remainder to (or take the excess from) the largest chunk(s).
  const order = chunks.map((_, i) => i).sort((a, b) => (weights[b] ?? 0) - (weights[a] ?? 0));
  let guard = 0;
  while (diff !== 0 && guard++ < 10_000) {
    for (const i of order) {
      if (diff > 0) {
        chunks[i]! += 1;
        diff -= 1;
      } else if (diff < 0 && chunks[i]! > 1) {
        chunks[i]! -= 1;
        diff += 1;
      }
      if (diff === 0) break;
    }
  }
  return chunks;
}
