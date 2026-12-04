import { describe, expect, it } from 'vitest';
import { daysBetween } from '@pathwright/shared';
import { generatePlanDraft } from './placeholder';

describe('generatePlanDraft (placeholder)', () => {
  const draft = generatePlanDraft({ goal: 'Ship the thing', constraints: { timelineWeeks: 10, startDate: '2026-01-05' } });

  it('produces contiguous phases covering the whole timeline', () => {
    expect(draft.phases[0]!.startDate).toBe('2026-01-05');
    for (let i = 1; i < draft.phases.length; i++) {
      expect(daysBetween(draft.phases[i - 1]!.endDate, draft.phases[i]!.startDate)).toBe(1);
    }
    expect(draft.phases.at(-1)!.endDate).toBe(draft.targetEndDate);
    expect(daysBetween(draft.startDate, draft.targetEndDate) + 1).toBe(70);
  });

  it('adds a milestone per phase and work items inside valid phases', () => {
    expect(draft.milestones).toHaveLength(draft.phases.length);
    for (const w of draft.workItems) expect(w.phaseOrder).toBeLessThanOrEqual(draft.phases.length);
  });

  it('is deterministic for the same input', () => {
    expect(generatePlanDraft({ goal: 'x' }, '2026-02-01')).toEqual(generatePlanDraft({ goal: 'x' }, '2026-02-01'));
  });
});
