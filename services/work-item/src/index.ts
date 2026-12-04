import { randomUUID } from 'node:crypto';
import {
  asObject, created, ok, optEnum, optString, optUuid, pathUuid, PRIORITIES, reqEnum, reqString, requireContext, requireItem,
  SK, stampEvent, tenantPk, toEntity, WORK_ITEM_STATUSES, WORK_ITEM_TYPES, ApiError,
  type Priority, type Route, type ServiceDeps, type WorkItem, type WorkItemType,
} from '@pathwright/shared';

export interface NewWorkItem {
  title: string; description?: string; type: WorkItemType; priority?: Priority; phaseId?: string;
}

export function createWorkItemService(deps: ServiceDeps) {
  const { store, events } = deps;

  /** Bulk create (used by plan generation). Does not publish ScopeChanged: it is initial plan content. */
  async function createMany(tenantId: string, planId: string, inputs: NewWorkItem[]): Promise<WorkItem[]> {
    const out: WorkItem[] = [];
    for (const i of inputs) {
      const now = new Date().toISOString();
      const item: WorkItem = {
        id: randomUUID(), tenantId, planId, phaseId: i.phaseId, title: i.title, description: i.description ?? '',
        type: i.type, status: 'backlog', priority: i.priority ?? 'medium', createdAt: now, updatedAt: now,
      };
      await store.put({ pk: tenantPk(tenantId), sk: SK.workItem(item.id), ...item });
      out.push(item);
    }
    return out;
  }

  async function listForPlan(tenantId: string, planId: string): Promise<WorkItem[]> {
    const items = await store.query(tenantPk(tenantId), SK.workItemPrefix);
    return items
      .map((i) => toEntity<WorkItem>(i))
      .filter((w) => w.planId === planId)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.title.localeCompare(b.title));
  }

  const routes: Route[] = [
    {
      method: 'POST', path: '/plans/:planId/work-items',
      handler: async (req) => {
        const ctx = await requireContext(req, deps, ['admin', 'pm', 'member']);
        const planId = pathUuid(req.params, 'planId');
        await requireItem(store, tenantPk(ctx.tenantId), SK.plan(planId), 'Plan');
        const body = asObject(req.body);
        const phaseId = optUuid(body, 'phaseId');
        if (phaseId) await requireItem(store, tenantPk(ctx.tenantId), SK.phase(phaseId), 'Phase');
        const [item] = await createMany(ctx.tenantId, planId, [{
          title: reqString(body, 'title', 300), description: optString(body, 'description'),
          type: reqEnum(body, 'type', WORK_ITEM_TYPES), priority: optEnum(body, 'priority', PRIORITIES), phaseId,
        }]);
        await events.publish(stampEvent({
          eventType: 'ScopeChanged', tenantId: ctx.tenantId, planId, changeType: 'added', workItemId: item!.id,
          summary: `Added ${item!.type} "${item!.title}"`, changedBy: ctx.userId,
        }));
        return created(item);
      },
    },
    {
      method: 'GET', path: '/plans/:planId/work-items',
      handler: async (req) => {
        const ctx = await requireContext(req, deps);
        const planId = pathUuid(req.params, 'planId');
        await requireItem(store, tenantPk(ctx.tenantId), SK.plan(planId), 'Plan');
        return ok(await listForPlan(ctx.tenantId, planId));
      },
    },
    {
      method: 'PATCH', path: '/work-items/:workItemId',
      handler: async (req) => {
        const ctx = await requireContext(req, deps, ['admin', 'pm', 'member']);
        const existing = toEntity<WorkItem>(
          await requireItem(store, tenantPk(ctx.tenantId), SK.workItem(pathUuid(req.params, 'workItemId')), 'Work item'),
        );
        const body = asObject(req.body);
        const status = optEnum(body, 'status', WORK_ITEM_STATUSES);
        const priority = optEnum(body, 'priority', PRIORITIES);
        const title = optString(body, 'title', 300);
        const description = optString(body, 'description');
        if (title !== undefined && !title) throw new ApiError('VALIDATION_ERROR', 'title: must not be empty', { field: 'title' });
        const updated: WorkItem = {
          ...existing,
          ...(title ? { title } : {}),
          ...(description !== undefined ? { description } : {}),
          ...(status ? { status } : {}),
          ...(priority ? { priority } : {}),
          updatedAt: new Date().toISOString(),
        };
        await store.put({ pk: tenantPk(ctx.tenantId), sk: SK.workItem(updated.id), ...updated });
        if (status && status !== existing.status) {
          await events.publish(stampEvent({
            eventType: 'WorkItemStatusChanged', tenantId: ctx.tenantId, planId: existing.planId, workItemId: existing.id,
            previousStatus: existing.status, newStatus: status,
          }));
        }
        if (priority && priority !== existing.priority) {
          await events.publish(stampEvent({
            eventType: 'ScopeChanged', tenantId: ctx.tenantId, planId: existing.planId, changeType: 'reprioritized',
            workItemId: existing.id, summary: `Priority of "${existing.title}" changed ${existing.priority} -> ${priority}`,
            changedBy: ctx.userId,
          }));
        }
        return ok(updated);
      },
    },
  ];

  return { routes, createMany, listForPlan };
}
