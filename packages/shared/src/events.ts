// Event schemas (solution architecture: "Core Events") + a local in-process bus.
//
// Commands and queries stay synchronous (REST). Events are only for reactions.
// Intended AWS mapping (NOT built in the base project, see docs/events.md):
//   EventBridge bus "pathwright-<env>", source "pathwright.<service>", detail-type = eventType, detail = event.
import { randomUUID } from 'node:crypto';
import type { Logger } from './logger';
import type { Severity } from './types';

interface Base { tenantId: string; occurredAt: string; planId: string }

export interface RiskRaised extends Base {
  eventType: 'RiskRaised'; riskId: string; severity: Severity; title: string; description: string; raisedBy: string;
}
export interface IssueRaised extends Base { eventType: 'IssueRaised'; issueId: string; title: string; raisedBy: string }
export interface DependencyStatusChanged extends Base {
  eventType: 'DependencyStatusChanged'; dependencyId: string; previousStatus: string;
  newStatus: 'active' | 'blocked' | 'resolved';
}
export interface ScopeChanged extends Base {
  eventType: 'ScopeChanged'; changeType: 'added' | 'removed' | 'reprioritized'; workItemId: string;
  summary: string; changedBy: string;
}
export interface PlanAdjustmentProposed extends Base {
  eventType: 'PlanAdjustmentProposed'; proposedBy: 'ai' | 'user';
  reason: 'scope_change' | 'dependency_blocked' | 'risk_raised' | 'manual';
  summary: string; proposedChanges: Record<string, unknown>;
}
export interface PlanAdjusted extends Base {
  eventType: 'PlanAdjusted'; reason: string; adjustedBy: 'ai' | 'user'; summary: string;
}
export interface WorkItemStatusChanged extends Base {
  eventType: 'WorkItemStatusChanged'; workItemId: string; previousStatus: string; newStatus: string;
}
/** Optional per the architecture ("if other consumers need it"). */
export interface PlanCreated extends Base { eventType: 'PlanCreated'; name: string; createdBy: string; generatedByAi: boolean }

export type DomainEvent =
  | RiskRaised | IssueRaised | DependencyStatusChanged | ScopeChanged
  | PlanAdjustmentProposed | PlanAdjusted | WorkItemStatusChanged | PlanCreated;

export type EventType = DomainEvent['eventType'];
export type EventHandler = (event: DomainEvent) => Promise<void> | void;

export interface EventPublisher {
  publish(event: DomainEvent): Promise<void>;
}

/** Distributive Omit so callers can pass any event without occurredAt. */
type DistributiveOmit<T, K extends keyof never> = T extends unknown ? Omit<T, K> : never;
export type NewEvent = DistributiveOmit<DomainEvent, 'occurredAt'>;

export function stampEvent(event: NewEvent): DomainEvent {
  return { ...event, occurredAt: new Date().toISOString() } as DomainEvent;
}

/**
 * Local stand-in for EventBridge: logs every event as JSON, records it (for tests) and dispatches it
 * to in-process subscribers. Subscriber failures never fail the publishing command.
 */
export class LocalEventBus implements EventPublisher {
  readonly published: DomainEvent[] = [];
  private handlers: { id: string; handler: EventHandler }[] = [];

  constructor(private readonly logger: Logger) {}

  subscribe(handler: EventHandler): void {
    this.handlers.push({ id: randomUUID(), handler });
  }

  async publish(event: DomainEvent): Promise<void> {
    this.published.push(event);
    this.logger.info('event.published', { event });
    for (const { handler } of this.handlers) {
      try {
        await handler(event);
      } catch (err) {
        this.logger.error('event.handler_failed', {
          eventType: event.eventType,
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }
  }
}
