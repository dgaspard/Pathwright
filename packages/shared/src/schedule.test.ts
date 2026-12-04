import { describe, expect, it } from 'vitest';
import { addDays, daysBetween, splitDuration } from './schedule';

describe('schedule helpers', () => {
  it('adds days across month boundaries', () => {
    expect(addDays('2026-01-30', 3)).toBe('2026-02-02');
    expect(daysBetween('2026-01-01', '2026-03-01')).toBe(59);
  });

  it('splits a duration so chunks sum to the total and are at least 1 day', () => {
    for (const total of [5, 7, 84, 100, 731]) {
      const chunks = splitDuration(total, [15, 20, 40, 15, 10]);
      expect(chunks.reduce((a, b) => a + b, 0)).toBe(total);
      expect(Math.min(...chunks)).toBeGreaterThanOrEqual(1);
    }
  });

  it('rejects impossible splits', () => {
    expect(() => splitDuration(3, [1, 1, 1, 1])).toThrow(RangeError);
  });
});
