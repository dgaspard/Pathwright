import { randomUUID } from 'node:crypto';
import {
  ok, pathUuid, requireContext, requireItem, SK, tenantPk, toEntity,
  type Notification, type Role, type Route, type ServiceDeps,
} from '@pathwright/shared';

type EventSource = { subscribe(handler: (e: import('@pathwright/shared').DomainEvent) => Promise<void> | void): void };

export function createNotificationService(deps: ServiceDeps) {
  const { store } = deps;

  async function notifyRoles(tenantId: string, roles: Role[], n: Omit<Notification, 'id' | 'tenantId' | 'userId' | 'read' | 'createdAt'>, exceptUserId?: string) {
    const members = await store.query<{ pk: string; sk: string; userId: string; role: Role }>(tenantPk(tenantId), SK.memberPrefix);
    for (const m of members.filter((x) => roles.includes(x.role) && x.userId !== exceptUserId)) {
      const notification: Notification = {
        id: randomUUID(), tenantId, userId: m.userId, read: false, createdAt: new Date().toISOString(), ...n,
      };
      await store.put({ pk: tenantPk(tenantId), sk: SK.notification(m.userId, notification.id), ...notification });
    }
  }

  /** Reactions to domain events (choreography). PMs/admins are the alert audience in the base project. */
  function registerReactions(bus: EventSource): void {
    bus.subscribe(async (e) => {
      const audience: Role[] = ['admin', 'pm'];
      switch (e.eventType) {
        case 'RiskRaised':
          if (e.severity === 'high' || e.severity === 'critical') {
            await notifyRoles(e.tenantId, audience, {
              type: 'RiskRaised', title: `${e.severity} risk raised: ${e.title}`, body: e.description, relatedPlanId: e.planId,
            }, e.raisedBy);
          }
          break;
        case 'PlanAdjustmentProposed':
          await notifyRoles(e.tenantId, audience, {
            type: 'PlanAdjustmentProposed', title: 'Plan adjustment proposed', body: e.summary, relatedPlanId: e.planId,
          });
          break;
        case 'DependencyStatusChanged':
          if (e.newStatus === 'blocked') {
            await notifyRoles(e.tenantId, audience, {
              type: 'DependencyBlocked', title: 'A dependency is blocked', body: `Dependency ${e.dependencyId} is now blocked.`,
              relatedPlanId: e.planId,
            });
          }
          break;
        default:
          break;
      }
    });
  }

  const routes: Route[] = [
    {
      method: 'GET', path: '/notifications',
      handler: async (req) => {
        const ctx = await requireContext(req, deps);
        const items = await store.query(tenantPk(ctx.tenantId), SK.notificationPrefix(ctx.userId));
        return ok(items.map((i) => toEntity<Notification>(i)).sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
      },
    },
    {
      method: 'POST', path: '/notifications/:id/read',
      handler: async (req) => {
        const ctx = await requireContext(req, deps);
        const sk = SK.notification(ctx.userId, pathUuid(req.params, 'id'));
        const item = await requireItem(store, tenantPk(ctx.tenantId), sk, 'Notification');
        const updated = { ...item, read: true };
        await store.put(updated);
        return ok(toEntity<Notification>(updated));
      },
    },
  ];

  return { routes, registerReactions };
}
