import { randomUUID } from 'node:crypto';
import {
  ApiError, asObject, created, DEPENDENCY_STATUSES, DEPENDENCY_TYPES, ok, optDate, optEnum, optString,
  parseConstraints, pathUuid, PLAN_STATUSES, reqDate, reqEnum, reqString, reqUuid, requireContext, requireItem, SK, stampEvent,
  tenantPk, toEntity, optInt,
  type AiOrchestrator, type Dependency, type Milestone, type Phase, type Plan, type Risk, type Route, type ServiceDeps, type WorkItem,
  type NewRisk,
} from '@pathwright/shared';

/** What plan generation needs from the Work Item and Risk services (injected; in-process in the base project). */
export interface PlanCollaborators {
  ai: AiOrchestrator;
  workItems: { createMany(tenantId: string, planId: string, items: { title: string; description?: string; type: WorkItem['type']; priority?: WorkItem['priority']; phaseId?: string }[]): Promise<WorkItem[]> };
  risks: { createMany(tenantId: string, planId: string, raisedBy: string, items: NewRisk[], opts: { publish: boolean }): Promise<Risk[]> };
}

export function createPlanService(deps: ServiceDeps, collab: PlanCollaborators) {
  const { store, events } = deps;

  async function loadPlan(tenantId: string, planId: string): Promise<Plan> {
    return toEntity<Plan>(await requireItem(store, tenantPk(tenantId), SK.plan(planId), 'Plan'));
  }

  async function forPlan<T extends { planId: string }>(tenantId: string, prefix: string, planId: string): Promise<T[]> {
    const items = await store.query(tenantPk(tenantId), prefix);
    return items.map((i) => toEntity<T>(i)).filter((x) => x.planId === planId);
  }

  async function detail(tenantId: string, planId: string) {
    const plan = await loadPlan(tenantId, planId);
    const phases = (await forPlan<Phase>(tenantId, SK.phasePrefix, planId)).sort((a, b) => a.order - b.order);
    const milestones = (await forPlan<Milestone>(tenantId, SK.milestonePrefix, planId)).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
    const dependencies = await forPlan<Dependency>(tenantId, SK.dependencyPrefix, planId);
    return { plan, phases, milestones, dependencies };
  }

  async function putPlan(plan: Plan) {
    await store.put({ pk: tenantPk(plan.tenantId), sk: SK.plan(plan.id), ...plan });
  }

  const routes: Route[] = [
    {
      method: 'POST', path: '/plans',
      handler: async (req) => {
        const ctx = await requireContext(req, deps, ['admin', 'pm']);
        const body = asObject(req.body);
        const programId = reqUuid(body, 'programId');
        await requireItem(store, tenantPk(ctx.tenantId), SK.program(programId), 'Program');
        const now = new Date().toISOString();
        const plan: Plan = {
          id: randomUUID(), tenantId: ctx.tenantId, programId, name: reqString(body, 'name', 200), goal: reqString(body, 'goal'),
          status: 'draft', startDate: optDate(body, 'startDate'), targetEndDate: optDate(body, 'targetEndDate'),
          createdAt: now, updatedAt: now,
        };
        await putPlan(plan);
        await events.publish(stampEvent({ eventType: 'PlanCreated', tenantId: ctx.tenantId, planId: plan.id, name: plan.name, createdBy: ctx.userId, generatedByAi: false }));
        return created(plan);
      },
    },
    {
      // ADDED to the contract: Create Plan flow = AI Orchestrator generates, Plan/Work Item/Risk services persist (sync).
      method: 'POST', path: '/plans/generate',
      handler: async (req) => {
        const ctx = await requireContext(req, deps, ['admin', 'pm']);
        const body = asObject(req.body);
        const programId = reqUuid(body, 'programId');
        await requireItem(store, tenantPk(ctx.tenantId), SK.program(programId), 'Program');
        const goal = reqString(body, 'goal');
        const draft = await collab.ai.generatePlan({
          goal, constraints: parseConstraints(body.constraints), stakeholderNotes: optString(body, 'stakeholderNotes'), programId,
        });

        const now = new Date().toISOString();
        const plan: Plan = {
          id: randomUUID(), tenantId: ctx.tenantId, programId, name: optString(body, 'name', 200) || draft.name, goal,
          status: 'draft', startDate: draft.startDate, targetEndDate: draft.targetEndDate, createdAt: now, updatedAt: now,
        };
        await putPlan(plan);

        const phaseByOrder = new Map<number, Phase>();
        for (const p of draft.phases) {
          const phase: Phase = { id: randomUUID(), planId: plan.id, name: p.name, order: p.order, startDate: p.startDate, endDate: p.endDate };
          await store.put({ pk: tenantPk(ctx.tenantId), sk: SK.phase(phase.id), ...phase });
          phaseByOrder.set(p.order, phase);
        }
        const milestones: Milestone[] = [];
        for (const m of draft.milestones) {
          const phase = phaseByOrder.get(m.phaseOrder);
          if (!phase) continue;
          const ms: Milestone = { id: randomUUID(), planId: plan.id, phaseId: phase.id, name: m.name, dueDate: m.dueDate, status: 'pending' };
          await store.put({ pk: tenantPk(ctx.tenantId), sk: SK.milestone(ms.id), ...ms });
          milestones.push(ms);
        }
        const workItems = await collab.workItems.createMany(ctx.tenantId, plan.id,
          draft.workItems.map((w) => ({ title: w.title, description: w.description, type: w.type, priority: w.priority, phaseId: phaseByOrder.get(w.phaseOrder)?.id })));
        const suggestedRisks = await collab.risks.createMany(ctx.tenantId, plan.id, ctx.userId, draft.suggestedRisks, { publish: false });

        await events.publish(stampEvent({ eventType: 'PlanCreated', tenantId: ctx.tenantId, planId: plan.id, name: plan.name, createdBy: ctx.userId, generatedByAi: true }));
        return created({ plan, phases: [...phaseByOrder.values()].sort((a, b) => a.order - b.order), milestones, workItems, suggestedRisks });
      },
    },
    {
      method: 'GET', path: '/plans',
      handler: async (req) => {
        const ctx = await requireContext(req, deps);
        const programId = req.query.programId;
        const items = (await store.query(tenantPk(ctx.tenantId), SK.planPrefix)).map((i) => toEntity<Plan>(i));
        return ok(items.filter((p) => !programId || p.programId === programId).sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
      },
    },
    {
      method: 'GET', path: '/plans/:planId',
      handler: async (req) => {
        const ctx = await requireContext(req, deps);
        return ok(await detail(ctx.tenantId, pathUuid(req.params, 'planId')));
      },
    },
    {
      method: 'PATCH', path: '/plans/:planId',
      handler: async (req) => {
        const ctx = await requireContext(req, deps, ['admin', 'pm']);
        const existing = await loadPlan(ctx.tenantId, pathUuid(req.params, 'planId'));
        const body = asObject(req.body);
        const name = optString(body, 'name', 200);
        const goal = optString(body, 'goal');
        if (name !== undefined && !name) throw new ApiError('VALIDATION_ERROR', 'name: must not be empty', { field: 'name' });
        const updated: Plan = {
          ...existing,
          ...(name ? { name } : {}), ...(goal ? { goal } : {}),
          ...(optEnum(body, 'status', PLAN_STATUSES) ? { status: optEnum(body, 'status', PLAN_STATUSES)! } : {}),
          ...(optDate(body, 'startDate') ? { startDate: optDate(body, 'startDate') } : {}),
          ...(optDate(body, 'targetEndDate') ? { targetEndDate: optDate(body, 'targetEndDate') } : {}),
          updatedAt: new Date().toISOString(),
        };
        await putPlan(updated);
        return ok(updated);
      },
    },
    {
      method: 'POST', path: '/plans/:planId/phases',
      handler: async (req) => {
        const ctx = await requireContext(req, deps, ['admin', 'pm']);
        const planId = pathUuid(req.params, 'planId');
        await loadPlan(ctx.tenantId, planId);
        const body = asObject(req.body);
        const phase: Phase = {
          id: randomUUID(), planId, name: reqString(body, 'name', 200), order: optInt(body, 'order', 1, 1000) ?? 1,
          startDate: reqDate(body, 'startDate'), endDate: reqDate(body, 'endDate'),
        };
        if (phase.endDate < phase.startDate) throw new ApiError('VALIDATION_ERROR', 'endDate must not be before startDate', { field: 'endDate' });
        await store.put({ pk: tenantPk(ctx.tenantId), sk: SK.phase(phase.id), ...phase });
        return created(phase);
      },
    },
    {
      method: 'POST', path: '/plans/:planId/milestones',
      handler: async (req) => {
        const ctx = await requireContext(req, deps, ['admin', 'pm']);
        const planId = pathUuid(req.params, 'planId');
        await loadPlan(ctx.tenantId, planId);
        const body = asObject(req.body);
        const phaseId = reqUuid(body, 'phaseId');
        await requireItem(store, tenantPk(ctx.tenantId), SK.phase(phaseId), 'Phase');
        const ms: Milestone = { id: randomUUID(), planId, phaseId, name: reqString(body, 'name', 200), dueDate: reqDate(body, 'dueDate'), status: 'pending' };
        await store.put({ pk: tenantPk(ctx.tenantId), sk: SK.milestone(ms.id), ...ms });
        return created(ms);
      },
    },
    {
      method: 'POST', path: '/plans/:planId/dependencies',
      handler: async (req) => {
        const ctx = await requireContext(req, deps, ['admin', 'pm']);
        const planId = pathUuid(req.params, 'planId');
        await loadPlan(ctx.tenantId, planId);
        const body = asObject(req.body);
        const dep: Dependency = {
          id: randomUUID(), planId, fromId: reqUuid(body, 'fromId'), toId: reqUuid(body, 'toId'),
          type: optEnum(body, 'type', DEPENDENCY_TYPES) ?? 'finish_to_start', status: 'active',
        };
        await store.put({ pk: tenantPk(ctx.tenantId), sk: SK.dependency(dep.id), ...dep });
        return created(dep);
      },
    },
    {
      method: 'PATCH', path: '/plans/:planId/dependencies/:dependencyId',
      handler: async (req) => {
        const ctx = await requireContext(req, deps, ['admin', 'pm', 'member']);
        const planId = pathUuid(req.params, 'planId');
        const existing = toEntity<Dependency>(await requireItem(store, tenantPk(ctx.tenantId), SK.dependency(pathUuid(req.params, 'dependencyId')), 'Dependency'));
        if (existing.planId !== planId) throw new ApiError('NOT_FOUND', 'Dependency not found');
        const status = reqEnum(asObject(req.body), 'status', DEPENDENCY_STATUSES);
        const updated: Dependency = { ...existing, status };
        await store.put({ pk: tenantPk(ctx.tenantId), sk: SK.dependency(updated.id), ...updated });
        if (status !== existing.status) {
          await events.publish(stampEvent({
            eventType: 'DependencyStatusChanged', tenantId: ctx.tenantId, planId, dependencyId: updated.id,
            previousStatus: existing.status, newStatus: status,
          }));
        }
        return ok(updated);
      },
    },
  ];

  return { routes, detail };
}
