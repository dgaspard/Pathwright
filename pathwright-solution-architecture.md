# Pathwright: Solution Architecture & Domain Contracts

**Status:** Draft  
**Date:** December 2026  
**Purpose:** Clear service boundaries and OpenAPI-style contracts for AI-assisted code generation  
**Related:** Pathwright Project Vision, Pathwright Workflow & Architecture

## Context

This is a testing/exploration application focused on modern development practices. Cost matters — prefer simple, serverless-friendly designs. Security baseline is required, but we do not need high availability or disaster recovery. AI usage should feel abundant.

**Service Communication:**  
- Synchronous REST (OpenAPI) for commands and queries  
- Asynchronous events (choreography) for “something happened that others should react to”

**Event Infrastructure:** AWS EventBridge (or SNS + SQS)  
**Event Style:** Event Notification + Event-Carried State Transfer  
**Outbox Pattern:** Add only if lost-update problems appear  
**Avoid in v1:** Full Event Sourcing and heavy Saga orchestration

**Multi-tenancy:** `X-Tenant-Id` header on all requests  
**AI Orchestrator:** Mostly internal (called by other services)

## Service Overview

| Service                  | Responsibility                                      | Exposure     |
|--------------------------|-----------------------------------------------------|--------------|
| Identity / Tenant        | Users, tenants, memberships, auth context           | Public       |
| Program                  | Programs and high-level roll-ups                    | Public       |
| Plan / Project           | Plans, phases, milestones, dependencies             | Public       |
| Work Item / Feature      | Features, deliverables, work items                  | Public       |
| Risk / Issue             | Risks, issues, decisions                            | Public       |
| AI Orchestrator          | Plan generation, adjustment, chat, risk suggestions | Internal     |
| Notification             | Alerts and activity feeds                           | Public       |

---

## Common Conventions

All public endpoints:
- Require `Authorization: Bearer <token>`
- Require `X-Tenant-Id: <uuid>`
- Return standard error shape:

```yaml
Error:
  type: object
  properties:
    code: { type: string }
    message: { type: string }
    details: { type: object }
```

---

## 1. Identity / Tenant Service

### Domain Models

```yaml
Tenant:
  type: object
  properties:
    id: { type: string, format: uuid }
    name: { type: string }
    createdAt: { type: string, format: date-time }

User:
  type: object
  properties:
    id: { type: string, format: uuid }
    email: { type: string }
    name: { type: string }

Membership:
  type: object
  properties:
    userId: { type: string, format: uuid }
    tenantId: { type: string, format: uuid }
    role: { type: string, enum: [admin, pm, member, viewer] }
```

### Key Endpoints

```yaml
POST /auth/magic-link
  summary: Request magic link
  requestBody:
    email: string

POST /auth/verify
  summary: Verify magic link / create session
  responses:
    200:
      token: string
      user: User

GET /tenants/{tenantId}
  summary: Get tenant

GET /tenants/{tenantId}/members
  summary: List members
```

---

## 2. Program Service

### Domain Models

```yaml
Program:
  type: object
  properties:
    id: { type: string, format: uuid }
    tenantId: { type: string, format: uuid }
    name: { type: string }
    description: { type: string }
    status: { type: string, enum: [active, on_hold, completed] }
    createdAt: { type: string, format: date-time }
    updatedAt: { type: string, format: date-time }
```

### Key Endpoints

```yaml
POST /programs
  summary: Create program
  requestBody:
    name: string
    description: string

GET /programs
  summary: List programs for tenant

GET /programs/{programId}
  summary: Get program

PATCH /programs/{programId}
  summary: Update program
```

---

## 3. Plan / Project Service

### Domain Models

```yaml
Plan:
  type: object
  properties:
    id: { type: string, format: uuid }
    tenantId: { type: string, format: uuid }
    programId: { type: string, format: uuid }
    name: { type: string }
    goal: { type: string }
    status: { type: string, enum: [draft, active, completed] }
    startDate: { type: string, format: date }
    targetEndDate: { type: string, format: date }
    createdAt: { type: string, format: date-time }
    updatedAt: { type: string, format: date-time }

Phase:
  type: object
  properties:
    id: { type: string, format: uuid }
    planId: { type: string, format: uuid }
    name: { type: string }
    order: { type: integer }
    startDate: { type: string, format: date }
    endDate: { type: string, format: date }

Milestone:
  type: object
  properties:
    id: { type: string, format: uuid }
    planId: { type: string, format: uuid }
    phaseId: { type: string, format: uuid }
    name: { type: string }
    dueDate: { type: string, format: date }
    status: { type: string, enum: [pending, completed, missed] }

Dependency:
  type: object
  properties:
    id: { type: string, format: uuid }
    planId: { type: string, format: uuid }
    fromId: { type: string, format: uuid }
    toId: { type: string, format: uuid }
    type: { type: string, enum: [finish_to_start, start_to_start] }
    status: { type: string, enum: [active, blocked, resolved] }
```

### Key Endpoints

```yaml
POST /plans
  summary: Create plan
  requestBody:
    programId: uuid
    name: string
    goal: string

GET /plans/{planId}
  summary: Get plan with phases, milestones, dependencies

POST /plans/{planId}/phases
POST /plans/{planId}/milestones
POST /plans/{planId}/dependencies

PATCH /plans/{planId}
  summary: Update plan metadata or dates
```

---

## 4. Work Item / Feature Service

### Domain Models

```yaml
WorkItem:
  type: object
  properties:
    id: { type: string, format: uuid }
    tenantId: { type: string, format: uuid }
    planId: { type: string, format: uuid }
    phaseId: { type: string, format: uuid }
    title: { type: string }
    description: { type: string }
    type: { type: string, enum: [feature, deliverable, task] }
    status: { type: string, enum: [backlog, in_progress, done] }
    priority: { type: string, enum: [low, medium, high] }
    createdAt: { type: string, format: date-time }
    updatedAt: { type: string, format: date-time }
```

### Key Endpoints

```yaml
POST /plans/{planId}/work-items
  summary: Create work item
  requestBody:
    title: string
    description: string
    type: string
    phaseId: uuid

GET /plans/{planId}/work-items
  summary: List work items for plan

PATCH /work-items/{workItemId}
  summary: Update status, priority, or details
```

---

## 5. Risk / Issue Service

### Domain Models

```yaml
Risk:
  type: object
  properties:
    id: { type: string, format: uuid }
    tenantId: { type: string, format: uuid }
    planId: { type: string, format: uuid }
    title: { type: string }
    description: { type: string }
    severity: { type: string, enum: [low, medium, high, critical] }
    status: { type: string, enum: [open, mitigated, closed] }
    raisedBy: { type: string, format: uuid }
    createdAt: { type: string, format: date-time }

Issue:
  type: object
  properties:
    id: { type: string, format: uuid }
    planId: { type: string, format: uuid }
    title: { type: string }
    status: { type: string, enum: [open, resolved] }
    createdAt: { type: string, format: date-time }
```

### Key Endpoints

```yaml
POST /plans/{planId}/risks
  summary: Raise a risk
  requestBody:
    title: string
    description: string
    severity: string

GET /plans/{planId}/risks
  summary: List risks

POST /plans/{planId}/issues
PATCH /risks/{riskId}
```

---

## 6. AI Orchestrator Service (Internal)

### Domain Models

```yaml
GeneratePlanRequest:
  type: object
  properties:
    goal: { type: string }
    constraints: { type: object }
    stakeholderNotes: { type: string }
    programId: { type: string, format: uuid }

GeneratePlanResponse:
  type: object
  properties:
    plan: { $ref: '#/Plan' }
    phases: { type: array, items: { $ref: '#/Phase' } }
    milestones: { type: array, items: { $ref: '#/Milestone' } }
    workItems: { type: array, items: { $ref: '#/WorkItem' } }
    suggestedRisks: { type: array, items: { $ref: '#/Risk' } }

AdjustPlanRequest:
  type: object
  properties:
    planId: { type: string, format: uuid }
    signalType: { type: string, enum: [scope_change, dependency_blocked, dependency_resolved, risk_raised] }
    signalPayload: { type: object }

ChatRequest:
  type: object
  properties:
    planId: { type: string, format: uuid }
    message: { type: string }
    context: { type: object }
```

### Key Endpoints (Internal)

```yaml
POST /internal/ai/generate-plan
  summary: Generate full plan from goal + constraints
  requestBody: GeneratePlanRequest
  responses:
    200: GeneratePlanResponse

POST /internal/ai/adjust-plan
  summary: Propose plan adjustments based on a signal
  requestBody: AdjustPlanRequest

POST /internal/ai/chat
  summary: Answer question or refine plan via chat
  requestBody: ChatRequest

POST /internal/ai/suggest-risks
  summary: Proactively suggest risks for a plan
```

---

## 7. Notification Service

### Domain Models

```yaml
Notification:
  type: object
  properties:
    id: { type: string, format: uuid }
    tenantId: { type: string, format: uuid }
    userId: { type: string, format: uuid }
    type: { type: string }
    title: { type: string }
    body: { type: string }
    relatedPlanId: { type: string, format: uuid }
    read: { type: boolean }
    createdAt: { type: string, format: date-time }
```

### Key Endpoints

```yaml
GET /notifications
  summary: List notifications for current user

POST /notifications/{id}/read
  summary: Mark as read
```

---

## Event-Driven Layer (Choreography)

Events are used only when something happens that other services or people should react to. Commands and queries stay synchronous via the OpenAPI contracts above.

**Pattern:** Choreography + Event Notification / Event-Carried State Transfer  
**Broker:** AWS EventBridge (preferred) or SNS + SQS  
**Goal:** Alert impacted people so they can accept or reject changes, without tight coupling between services.

### Core Events

```yaml
RiskRaised:
  eventType: RiskRaised
  tenantId: uuid
  planId: uuid
  riskId: uuid
  severity: low | medium | high | critical
  title: string
  description: string
  raisedBy: uuid
  occurredAt: datetime

IssueRaised:
  eventType: IssueRaised
  tenantId: uuid
  planId: uuid
  issueId: uuid
  title: string
  raisedBy: uuid
  occurredAt: datetime

DependencyStatusChanged:
  eventType: DependencyStatusChanged
  tenantId: uuid
  planId: uuid
  dependencyId: uuid
  previousStatus: string
  newStatus: active | blocked | resolved
  occurredAt: datetime

ScopeChanged:
  eventType: ScopeChanged
  tenantId: uuid
  planId: uuid
  changeType: added | removed | reprioritized
  workItemId: uuid
  summary: string
  changedBy: uuid
  occurredAt: datetime

PlanAdjustmentProposed:
  eventType: PlanAdjustmentProposed
  tenantId: uuid
  planId: uuid
  proposedBy: ai | user
  reason: scope_change | dependency_blocked | risk_raised | manual
  summary: string
  proposedChanges: object
  occurredAt: datetime

PlanAdjusted:
  eventType: PlanAdjusted
  tenantId: uuid
  planId: uuid
  reason: string
  adjustedBy: ai | user
  summary: string
  occurredAt: datetime

WorkItemStatusChanged:
  eventType: WorkItemStatusChanged
  tenantId: uuid
  planId: uuid
  workItemId: uuid
  previousStatus: string
  newStatus: string
  occurredAt: datetime
```

### Typical Choreography Flows

1. **Someone raises a risk**
   - Risk Service writes the risk (sync command)
   - Risk Service publishes `RiskRaised` (event-carried state)
   - AI Orchestrator reacts → may call internal adjust logic → publishes `PlanAdjustmentProposed`
   - Notification Service reacts → alerts impacted users
   - Users can accept or reject the proposed adjustment (sync command back to Plan Service)

2. **Dependency is blocked**
   - Plan Service updates dependency status
   - Publishes `DependencyStatusChanged`
   - AI Orchestrator and Notification Service react independently

3. **Scope changes**
   - Work Item Service updates the item
   - Publishes `ScopeChanged`
   - AI Orchestrator proposes timeline/phase impact via `PlanAdjustmentProposed`
   - Impacted users are notified and can accept/reject

### Accept / Reject Flow

Proposed changes (especially AI-driven) are not applied automatically in a way that surprises people.

- AI or a service publishes `PlanAdjustmentProposed`
- Notification Service creates alerts for relevant users (PM, affected owners, etc.)
- User reviews the proposal in the UI
- User calls a synchronous endpoint (e.g. `POST /plans/{planId}/adjustments/{id}/accept` or `/reject`)
- On accept, Plan Service applies the change and publishes `PlanAdjusted`

This keeps the “something happened” path event-driven while leaving the final decision as an explicit command.

### Implementation Notes

- Events should carry enough state that most consumers do not need an immediate synchronous call back.
- All events include `tenantId` and `occurredAt`.
- Start without the Outbox pattern. Add it later only if events are being lost.
- Live UI updates can subscribe to the same events (via WebSocket fan-out from a small consumer or AppSync).
- Keep event schemas simple and version them if they need to evolve.

---

## Cross-Service Flows

1. **Create Plan**
   - Frontend → AI Orchestrator (generate) or Plan Service
   - AI Orchestrator returns structure
   - Plan, Work Item, and Risk services persist their pieces (sync)
   - Optional: publish `PlanCreated` if other consumers need it

2. **Raise Risk (event-driven)**
   - Frontend → Risk Service (sync command)
   - Risk Service publishes `RiskRaised`
   - AI Orchestrator and Notification Service react independently
   - AI may publish `PlanAdjustmentProposed`
   - Users accept/reject via sync command

3. **Chat about Plan**
   - Frontend → AI Orchestrator (sync)
   - AI Orchestrator loads context from other services as needed
   - Returns answer or proposed edits

---

## Notes for Code Generation

- All services are multi-tenant via `X-Tenant-Id`.
- Prefer idempotent creates where practical.
- AI Orchestrator should be callable by other services but not directly exposed to the public internet in v1.
- Commands and queries stay synchronous (OpenAPI). Events are only for reactions.
- Keep contracts and event schemas stable; version them if breaking changes are needed.
- These contracts are the source of truth for domain models, service interfaces, and event shapes.

---

*Use these contracts as the primary input when generating domain models, service implementations, and API handlers.*
