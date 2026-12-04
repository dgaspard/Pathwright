// AI Orchestrator service interface (shared so other services depend on the interface, not an implementation).
import { asObject, optInt, optDate, optString, type Obj } from './validate';
import { ApiError } from './errors';
import type { Priority, Severity, WorkItemType } from './types';

export interface PlanConstraints {
  timelineWeeks?: number;
  teamSize?: number;
  budget?: string;
  techStack?: string[];
  startDate?: string;
}

export interface GeneratePlanRequest {
  goal: string;
  constraints?: PlanConstraints;
  stakeholderNotes?: string;
  programId?: string;
}

// Drafts carry no ids: ids are assigned when the Plan / Work Item / Risk services persist them.
export interface PhaseDraft { name: string; order: number; startDate: string; endDate: string }
export interface MilestoneDraft { name: string; phaseOrder: number; dueDate: string }
export interface WorkItemDraft {
  title: string; description: string; type: WorkItemType; priority: Priority; phaseOrder: number;
}
export interface RiskDraft { title: string; description: string; severity: Severity }
export interface PlanDraft {
  name: string; goal: string; startDate: string; targetEndDate: string;
  phases: PhaseDraft[]; milestones: MilestoneDraft[]; workItems: WorkItemDraft[]; suggestedRisks: RiskDraft[];
}

export type SignalType = 'scope_change' | 'dependency_blocked' | 'dependency_resolved' | 'risk_raised';
export const SIGNAL_TYPES: readonly SignalType[] = [
  'scope_change', 'dependency_blocked', 'dependency_resolved', 'risk_raised',
];
export interface AdjustPlanRequest { planId: string; signalType: SignalType; signalPayload: Record<string, unknown> }
export interface PlanAdjustmentProposal { summary: string; proposedChanges: Record<string, unknown> }
export interface ChatRequest { planId: string; message: string; context?: Record<string, unknown> }
export interface ChatResponse { reply: string }
export interface SuggestRisksRequest { planId: string; context?: Record<string, unknown> }
export interface SuggestRisksResponse { risks: RiskDraft[] }

/** Context the orchestrator receives about an existing plan (loaded by the caller / service). */
export interface PlanContext { name: string; goal: string; phaseCount: number; workItemCount: number; openRiskCount: number }

export interface AiOrchestrator {
  generatePlan(req: GeneratePlanRequest): Promise<PlanDraft>;
  adjustPlan(req: AdjustPlanRequest, plan?: PlanContext): Promise<PlanAdjustmentProposal>;
  chat(req: ChatRequest, plan?: PlanContext): Promise<ChatResponse>;
  suggestRisks(req: SuggestRisksRequest, plan?: PlanContext): Promise<SuggestRisksResponse>;
}

export function parseConstraints(raw: unknown): PlanConstraints | undefined {
  if (raw === undefined || raw === null) return undefined;
  const o: Obj = asObject(raw, 'constraints');
  const stack = o.techStack;
  let techStack: string[] | undefined;
  if (stack !== undefined) {
    if (!Array.isArray(stack) || stack.length > 20 || stack.some((s) => typeof s !== 'string' || s.length > 80)) {
      throw new ApiError('VALIDATION_ERROR', 'constraints.techStack must be an array of up to 20 short strings', {
        field: 'constraints.techStack',
      });
    }
    techStack = stack as string[];
  }
  return {
    timelineWeeks: optInt(o, 'timelineWeeks', 1, 104),
    teamSize: optInt(o, 'teamSize', 1, 500),
    budget: optString(o, 'budget', 200),
    techStack,
    startDate: optDate(o, 'startDate'),
  };
}
