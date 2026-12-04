import {
  asObject, optUuid, ok, parseConstraints, reqEnum, reqString, reqUuid, requireInternal, SIGNAL_TYPES, SK, stampEvent,
  tenantPk, toEntity, ApiError,
  type AiOrchestrator, type Config, type EventPublisher, type Logger, type Plan, type PlanContext, type Route, type Store,
} from '@pathwright/shared';
import { GrokOrchestrator } from './grok';
import { PlaceholderOrchestrator } from './placeholder';

export { PlaceholderOrchestrator, generatePlanDraft } from './placeholder';
export { GrokOrchestrator } from './grok';
export { PLAN_SYSTEM_PROMPT, CHAT_SYSTEM_PROMPT } from './prompts';

export interface AiDeps {
  store: Store;
  events: EventPublisher & { subscribe?: (h: (e: import('@pathwright/shared').DomainEvent) => Promise<void> | void) => void };
  logger: Logger;
  config: Config;
  /** Override the implementation (tests). */
  orchestrator?: AiOrchestrator;
}

export function createOrchestrator(config: Config, logger: Logger): AiOrchestrator {
  return config.aiProvider === 'grok' ? new GrokOrchestrator(config, logger) : new PlaceholderOrchestrator();
}

export function createAiOrchestratorService(deps: AiDeps) {
  const { store, events, logger, config } = deps;
  const orchestrator = deps.orchestrator ?? createOrchestrator(config, logger);

  async function planContext(tenantId: string, planId: string): Promise<PlanContext | undefined> {
    const item = await store.get(tenantPk(tenantId), SK.plan(planId));
    if (!item) return undefined;
    const plan = toEntity<Plan>(item);
    const forPlan = async (prefix: string) =>
      (await store.query<{ pk: string; sk: string; planId: string; status?: string }>(tenantPk(tenantId), prefix)).filter((i) => i.planId === planId);
    return {
      name: plan.name, goal: plan.goal, phaseCount: (await forPlan(SK.phasePrefix)).length,
      workItemCount: (await forPlan(SK.workItemPrefix)).length,
      openRiskCount: (await forPlan(SK.riskPrefix)).filter((r) => r.status === 'open').length,
    };
  }

  const tenantOf = (headers: Record<string, string>) => {
    const t = headers['x-tenant-id'];
    return t ? reqUuid({ t }, 't') : undefined;
  };
  const guarded = (fn: Route['handler']): Route['handler'] => async (req) => {
    requireInternal(req, config.internalToken);
    return fn(req);
  };

  // Internal endpoints (not exposed publicly): protected by X-Internal-Token.
  const routes: Route[] = [
    {
      method: 'POST', path: '/internal/ai/generate-plan',
      handler: guarded(async (req) => {
        const body = asObject(req.body);
        return ok(await orchestrator.generatePlan({
          goal: reqString(body, 'goal', 4000), constraints: parseConstraints(body.constraints),
          stakeholderNotes: typeof body.stakeholderNotes === 'string' ? body.stakeholderNotes : undefined,
          programId: optUuid(body, 'programId'),
        }));
      }),
    },
    {
      method: 'POST', path: '/internal/ai/adjust-plan',
      handler: guarded(async (req) => {
        const body = asObject(req.body);
        const tenantId = tenantOf(req.headers);
        const planId = reqUuid(body, 'planId');
        const payload = body.signalPayload;
        return ok(await orchestrator.adjustPlan({
          planId, signalType: reqEnum(body, 'signalType', SIGNAL_TYPES),
          signalPayload: payload && typeof payload === 'object' ? (payload as Record<string, unknown>) : {},
        }, tenantId ? await planContext(tenantId, planId) : undefined));
      }),
    },
    {
      method: 'POST', path: '/internal/ai/chat',
      handler: guarded(async (req) => {
        const body = asObject(req.body);
        const tenantId = tenantOf(req.headers);
        const planId = reqUuid(body, 'planId');
        return ok(await orchestrator.chat({ planId, message: reqString(body, 'message', 4000) },
          tenantId ? await planContext(tenantId, planId) : undefined));
      }),
    },
    {
      method: 'POST', path: '/internal/ai/suggest-risks',
      handler: guarded(async (req) => {
        const planId = reqUuid(asObject(req.body), 'planId');
        const tenantId = tenantOf(req.headers);
        if (!tenantId) throw new ApiError('VALIDATION_ERROR', 'X-Tenant-Id header is required', { field: 'X-Tenant-Id' });
        return ok(await orchestrator.suggestRisks({ planId }, await planContext(tenantId, planId)));
      }),
    },
  ];

  /**
   * Event reactions: a high/critical RiskRaised asks the orchestrator for an adjustment and publishes
   * PlanAdjustmentProposed. Nothing is applied automatically; a PM accepts/rejects later (not in base project).
   */
  function registerReactions(): void {
    events.subscribe?.(async (event) => {
      if (event.eventType !== 'RiskRaised' || !['high', 'critical'].includes(event.severity)) return;
      const proposal = await orchestrator.adjustPlan(
        { planId: event.planId, signalType: 'risk_raised', signalPayload: { riskId: event.riskId, severity: event.severity, title: event.title } },
        await planContext(event.tenantId, event.planId),
      );
      await events.publish(stampEvent({
        eventType: 'PlanAdjustmentProposed', tenantId: event.tenantId, planId: event.planId, proposedBy: 'ai',
        reason: 'risk_raised', summary: proposal.summary, proposedChanges: proposal.proposedChanges,
      }));
    });
  }

  return { routes, orchestrator, registerReactions };
}
