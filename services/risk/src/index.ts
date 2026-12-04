import { randomUUID } from 'node:crypto';
import {
  ApiError, asObject, created, ok, optEnum, optString, pathUuid, reqEnum, reqString, requireContext, requireItem,
  RISK_STATUSES, SEVERITIES, SK, stampEvent, tenantPk, toEntity,
  type Issue, type NewRisk, type Risk, type Route, type ServiceDeps,
} from '@pathwright/shared';


export function createRiskService(deps: ServiceDeps) {
  const { store, events } = deps;

  /**
   * Persist risks. `publish: false` is used for AI-suggested risks at plan creation so a freshly generated
   * plan does not trigger a burst of RiskRaised reactions.
   */
  async function createMany(
    tenantId: string, planId: string, raisedBy: string, inputs: NewRisk[], opts: { publish: boolean },
  ): Promise<Risk[]> {
    const out: Risk[] = [];
    for (const i of inputs) {
      const risk: Risk = {
        id: randomUUID(), tenantId, planId, title: i.title, description: i.description ?? '', severity: i.severity,
        status: 'open', raisedBy, createdAt: new Date().toISOString(),
      };
      await store.put({ pk: tenantPk(tenantId), sk: SK.risk(risk.id), ...risk });
      out.push(risk);
      if (opts.publish) {
        await events.publish(stampEvent({
          eventType: 'RiskRaised', tenantId, planId, riskId: risk.id, severity: risk.severity, title: risk.title,
          description: risk.description, raisedBy,
        }));
      }
    }
    return out;
  }

  async function listForPlan(tenantId: string, planId: string): Promise<Risk[]> {
    const items = await store.query(tenantPk(tenantId), SK.riskPrefix);
    return items.map((i) => toEntity<Risk>(i)).filter((r) => r.planId === planId)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.title.localeCompare(b.title));
  }

  const routes: Route[] = [
    {
      method: 'POST', path: '/plans/:planId/risks',
      handler: async (req) => {
        const ctx = await requireContext(req, deps, ['admin', 'pm', 'member']);
        const planId = pathUuid(req.params, 'planId');
        await requireItem(store, tenantPk(ctx.tenantId), SK.plan(planId), 'Plan');
        const body = asObject(req.body);
        const [risk] = await createMany(ctx.tenantId, planId, ctx.userId, [{
          title: reqString(body, 'title', 300), description: optString(body, 'description'),
          severity: reqEnum(body, 'severity', SEVERITIES),
        }], { publish: true });
        return created(risk);
      },
    },
    {
      method: 'GET', path: '/plans/:planId/risks',
      handler: async (req) => {
        const ctx = await requireContext(req, deps);
        const planId = pathUuid(req.params, 'planId');
        await requireItem(store, tenantPk(ctx.tenantId), SK.plan(planId), 'Plan');
        return ok(await listForPlan(ctx.tenantId, planId));
      },
    },
    {
      method: 'POST', path: '/plans/:planId/issues',
      handler: async (req) => {
        const ctx = await requireContext(req, deps, ['admin', 'pm', 'member']);
        const planId = pathUuid(req.params, 'planId');
        await requireItem(store, tenantPk(ctx.tenantId), SK.plan(planId), 'Plan');
        const issue: Issue = {
          id: randomUUID(), planId, title: reqString(asObject(req.body), 'title', 300), status: 'open',
          createdAt: new Date().toISOString(),
        };
        await store.put({ pk: tenantPk(ctx.tenantId), sk: SK.issue(issue.id), ...issue });
        await events.publish(stampEvent({
          eventType: 'IssueRaised', tenantId: ctx.tenantId, planId, issueId: issue.id, title: issue.title, raisedBy: ctx.userId,
        }));
        return created(issue);
      },
    },
    {
      method: 'PATCH', path: '/risks/:riskId',
      handler: async (req) => {
        const ctx = await requireContext(req, deps, ['admin', 'pm', 'member']);
        const existing = toEntity<Risk>(
          await requireItem(store, tenantPk(ctx.tenantId), SK.risk(pathUuid(req.params, 'riskId')), 'Risk'),
        );
        const body = asObject(req.body);
        const title = optString(body, 'title', 300);
        if (title !== undefined && !title) throw new ApiError('VALIDATION_ERROR', 'title: must not be empty', { field: 'title' });
        const updated: Risk = {
          ...existing,
          ...(title ? { title } : {}),
          ...(optString(body, 'description') !== undefined ? { description: optString(body, 'description')! } : {}),
          ...(optEnum(body, 'severity', SEVERITIES) ? { severity: optEnum(body, 'severity', SEVERITIES)! } : {}),
          ...(optEnum(body, 'status', RISK_STATUSES) ? { status: optEnum(body, 'status', RISK_STATUSES)! } : {}),
        };
        await store.put({ pk: tenantPk(ctx.tenantId), sk: SK.risk(updated.id), ...updated });
        return ok(updated);
      },
    },
  ];

  return { routes, createMany, listForPlan };
}
