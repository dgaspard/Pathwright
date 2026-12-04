import {
  addDays, splitDuration,
  type AdjustPlanRequest, type AiOrchestrator, type ChatRequest, type ChatResponse, type GeneratePlanRequest, type PlanAdjustmentProposal,
  type PlanContext, type PlanDraft, type RiskDraft, type SuggestRisksRequest, type SuggestRisksResponse, type WorkItemDraft,
} from '@pathwright/shared';

const PHASES = [
  { name: 'Discovery', weight: 15, items: ['Stakeholder interviews and goal framing', 'Current-state assessment'] },
  { name: 'Planning & Design', weight: 20, items: ['Solution design and scope baseline', 'Delivery plan and dependency map'] },
  { name: 'Build', weight: 40, items: ['Core capability delivery', 'Integration and data work'] },
  { name: 'Validation', weight: 15, items: ['End-to-end testing and acceptance', 'Operational readiness review'] },
  { name: 'Launch & Adoption', weight: 10, items: ['Release and cutover', 'Training and adoption follow-up'] },
] as const;

export function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

/** Pure + deterministic: the same request always yields the same draft (startDate defaults to today). */
export function generatePlanDraft(req: GeneratePlanRequest, today: string = todayIso()): PlanDraft {
  const c = req.constraints ?? {};
  const weeks = c.timelineWeeks ?? 12;
  const totalDays = Math.max(weeks * 7, PHASES.length);
  const startDate = c.startDate ?? today;
  const lengths = splitDuration(totalDays, PHASES.map((p) => p.weight));

  let cursor = startDate;
  const phases = PHASES.map((p, i) => {
    const start = cursor;
    const end = addDays(start, lengths[i]! - 1);
    cursor = addDays(end, 1);
    return { name: p.name, order: i + 1, startDate: start, endDate: end };
  });

  const milestones = phases.map((p) => ({ name: `${p.name} complete`, phaseOrder: p.order, dueDate: p.endDate }));

  const workItems: WorkItemDraft[] = PHASES.flatMap((p, i) =>
    p.items.map((title, j): WorkItemDraft => ({
      title: title,
      description: `${title} for: ${req.goal}`,
      type: j === 0 ? 'deliverable' : 'task',
      priority: i === 2 && j === 0 ? 'high' : 'medium',
      phaseOrder: i + 1,
    })),
  );

  const stack = c.techStack?.length ? c.techStack.join(', ') : undefined;
  const risks: RiskDraft[] = [
    {
      title: 'Timeline pressure',
      description: `${weeks} weeks may be tight for the stated scope${c.teamSize ? ` with a team of ${c.teamSize}` : ''}.`,
      severity: weeks < 8 ? 'high' : 'medium',
    },
    { title: 'Scope creep', description: 'Stakeholder requests may expand scope after the baseline is set.', severity: 'medium' },
  ];
  if (stack) risks.push({ title: 'Technology readiness', description: `Team familiarity and integration risk with: ${stack}.`, severity: 'low' });
  if (req.stakeholderNotes) risks.push({ title: 'Unresolved stakeholder concerns', description: req.stakeholderNotes.slice(0, 300), severity: 'medium' });

  const name = req.goal.length > 60 ? `${req.goal.slice(0, 57)}...` : req.goal;
  return {
    name, goal: req.goal, startDate, targetEndDate: addDays(startDate, totalDays - 1), phases, milestones, workItems,
    suggestedRisks: risks,
  };
}

/** Deterministic stand-in for all four orchestrator capabilities. No network, no API key. */
export class PlaceholderOrchestrator implements AiOrchestrator {
  async generatePlan(req: GeneratePlanRequest): Promise<PlanDraft> {
    return generatePlanDraft(req);
  }

  async adjustPlan(req: AdjustPlanRequest, _plan?: PlanContext): Promise<PlanAdjustmentProposal> {
    switch (req.signalType) {
      case 'risk_raised':
        return {
          summary: 'Add a mitigation task and a 5-day schedule buffer to the current phase.',
          proposedChanges: { addBufferDays: 5, addWorkItems: [{ title: `Mitigate: ${String(req.signalPayload.title ?? 'raised risk')}`, type: 'task', priority: 'high' }] },
        };
      case 'dependency_blocked':
        return { summary: 'Re-sequence dependent work and flag the blocked milestone as at risk.', proposedChanges: { flagMilestoneAtRisk: true } };
      case 'dependency_resolved':
        return { summary: 'Unblock dependent work; consider pulling milestones forward.', proposedChanges: { unblockDependents: true } };
      case 'scope_change':
        return { summary: 'Re-estimate affected phase and extend its end date if needed.', proposedChanges: { reestimatePhase: true } };
    }
  }

  async chat(req: ChatRequest, plan?: PlanContext): Promise<ChatResponse> {
    const about = plan
      ? `"${plan.name}" has ${plan.phaseCount} phases, ${plan.workItemCount} work items and ${plan.openRiskCount} open risks.`
      : 'I could not load that plan.';
    return { reply: `(placeholder AI) ${about} You asked: "${req.message}"` };
  }

  async suggestRisks(_req: SuggestRisksRequest, plan?: PlanContext): Promise<SuggestRisksResponse> {
    return {
      risks: [
        {
          title: 'Key-person dependency',
          description: `Critical knowledge for ${plan?.name ?? 'this plan'} may sit with one or two people.`,
          severity: 'medium',
        },
      ],
    };
  }
}
