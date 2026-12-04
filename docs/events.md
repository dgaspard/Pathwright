# Events: intended EventBridge design (not built in the base project)

Commands and queries are synchronous REST (see `openapi/`). Events exist only so other services and people can
*react* to something that happened. In the base project events are **published** through `LocalEventBus`
(`packages/shared/src/events.ts`): each event is logged as JSON, recorded for tests, and dispatched in-process to
subscribers. No EventBridge infrastructure is created yet.

## Published today

| Event | Published by | Trigger |
|---|---|---|
| `PlanCreated` (optional) | Plan | `POST /plans`, `POST /plans/generate` |
| `RiskRaised` | Risk | `POST /plans/{id}/risks` (not for AI-suggested risks at plan creation) |
| `IssueRaised` | Risk | `POST /plans/{id}/issues` |
| `ScopeChanged` | Work Item | work item added, or priority changed |
| `WorkItemStatusChanged` | Work Item | status changed via `PATCH /work-items/{id}` |
| `DependencyStatusChanged` | Plan | `PATCH /plans/{id}/dependencies/{depId}` |
| `PlanAdjustmentProposed` | AI Orchestrator | reaction to high/critical `RiskRaised` |
| `PlanAdjusted` | Plan | defined, **not yet published** (needs the accept/reject endpoints) |

## In-process reactions today

- AI Orchestrator: `RiskRaised` (high, critical) -> `adjustPlan` -> publishes `PlanAdjustmentProposed`
- Notification: `RiskRaised` (high, critical), `PlanAdjustmentProposed`, `DependencyStatusChanged` (blocked) -> notify PMs/admins

## Intended EventBridge mapping (future)

- One bus per environment: `pathwright-<env>`.
- `source`: `pathwright.<service>`; `detail-type`: the `eventType`; `detail`: the event payload (always includes `tenantId`, `occurredAt`).

| Rule (event pattern) | Target |
|---|---|
| `detail-type: RiskRaised` with `severity in [high, critical]` | AI Orchestrator Lambda, Notification Lambda |
| `detail-type: ScopeChanged` | AI Orchestrator Lambda |
| `detail-type: DependencyStatusChanged` | AI Orchestrator Lambda, Notification Lambda |
| `detail-type: PlanAdjustmentProposed` | Notification Lambda, WebSocket fan-out consumer |
| `detail-type: PlanAdjusted` | Notification Lambda, WebSocket fan-out consumer |
| `detail-type: WorkItemStatusChanged`, `IssueRaised` | Notification Lambda (as needed) |

To switch: implement `EventPublisher` with `PutEvents` and use it in place of `LocalEventBus` in `services/gateway/src/app.ts`.
The Outbox pattern stays out until lost events are observed.
