// Machine-readable form of the contracts in pathwright-solution-architecture.md.
// `npm run openapi` turns this into openapi/<service>.openapi.{yaml,json}.
// Keep this file in sync with the markdown contract (the markdown stays the human-readable source).
// Deviations from the markdown (additions needed to make the base project work) are marked ADDED.

export type Schema = Record<string, unknown>;
export interface Endpoint {
  method: 'get' | 'post' | 'patch';
  path: string;
  operationId: string;
  summary: string;
  request?: Schema;
  query?: { name: string; schema: Schema; description?: string }[];
  response: { status: number; schema: Schema };
  /** Public endpoints that need no bearer token / tenant header. */
  open?: boolean;
  internal?: boolean;
}
export interface ServiceContract { id: string; title: string; description: string; endpoints: Endpoint[] }

const ref = (name: string): Schema => ({ $ref: `#/components/schemas/${name}` });
const list = (name: string): Schema => ({ type: 'array', items: ref(name) });
const uuid: Schema = { type: 'string', format: 'uuid' };
const str: Schema = { type: 'string' };
const date: Schema = { type: 'string', format: 'date' };
const dateTime: Schema = { type: 'string', format: 'date-time' };
const int: Schema = { type: 'integer' };
const en = (...values: string[]): Schema => ({ type: 'string', enum: values });
const obj = (properties: Record<string, Schema>, required: string[] = [], extra: Schema = {}): Schema => ({
  type: 'object', properties, ...(required.length ? { required } : {}), ...extra,
});
const anyObject: Schema = { type: 'object', additionalProperties: true };

export const schemas: Record<string, Schema> = {
  Error: obj({ code: str, message: str, details: anyObject }, ['code', 'message']),

  Tenant: obj({ id: uuid, name: str, createdAt: dateTime }, ['id', 'name', 'createdAt']),
  User: obj({ id: uuid, email: str, name: str }, ['id', 'email', 'name']),
  Membership: obj({ userId: uuid, tenantId: uuid, role: en('admin', 'pm', 'member', 'viewer') }, ['userId', 'tenantId', 'role']),
  MagicLinkRequest: obj({ email: str }, ['email']),
  MagicLinkResponse: obj({ sent: { type: 'boolean' }, devCode: { ...str, description: 'Only returned when AUTH_MODE=local and NODE_ENV != production.' } }, ['sent']),
  VerifyRequest: obj({ email: str, code: str }, ['email', 'code']),
  VerifyResponse: obj({ token: str, user: ref('User'), memberships: list('Membership') }, ['token', 'user', 'memberships']),
  Member: obj({ user: ref('User'), role: en('admin', 'pm', 'member', 'viewer') }, ['user', 'role']),

  Program: obj({
    id: uuid, tenantId: uuid, name: str, description: str, status: en('active', 'on_hold', 'completed'),
    createdAt: dateTime, updatedAt: dateTime,
  }, ['id', 'tenantId', 'name', 'status']),
  CreateProgramRequest: obj({ name: str, description: str }, ['name']),
  UpdateProgramRequest: obj({ name: str, description: str, status: en('active', 'on_hold', 'completed') }),

  Plan: obj({
    id: uuid, tenantId: uuid, programId: uuid, name: str, goal: str, status: en('draft', 'active', 'completed'),
    startDate: date, targetEndDate: date, createdAt: dateTime, updatedAt: dateTime,
  }, ['id', 'tenantId', 'programId', 'name', 'goal', 'status']),
  Phase: obj({ id: uuid, planId: uuid, name: str, order: int, startDate: date, endDate: date }, ['id', 'planId', 'name', 'order']),
  Milestone: obj({
    id: uuid, planId: uuid, phaseId: uuid, name: str, dueDate: date, status: en('pending', 'completed', 'missed'),
  }, ['id', 'planId', 'name', 'dueDate', 'status']),
  Dependency: obj({
    id: uuid, planId: uuid, fromId: uuid, toId: uuid, type: en('finish_to_start', 'start_to_start'),
    status: en('active', 'blocked', 'resolved'),
  }, ['id', 'planId', 'fromId', 'toId', 'type', 'status']),
  CreatePlanRequest: obj({ programId: uuid, name: str, goal: str, startDate: date, targetEndDate: date }, ['programId', 'name', 'goal']),
  UpdatePlanRequest: obj({ name: str, goal: str, status: en('draft', 'active', 'completed'), startDate: date, targetEndDate: date }),
  PlanConstraints: obj({
    timelineWeeks: int, teamSize: int, budget: str, techStack: { type: 'array', items: str }, startDate: date,
  }),
  GeneratePlanCommand: obj({
    programId: uuid, goal: str, name: str, constraints: ref('PlanConstraints'), stakeholderNotes: str,
  }, ['programId', 'goal']),
  PlanDetail: obj({
    plan: ref('Plan'), phases: list('Phase'), milestones: list('Milestone'), dependencies: list('Dependency'),
  }, ['plan', 'phases', 'milestones', 'dependencies']),
  GeneratedPlan: obj({
    plan: ref('Plan'), phases: list('Phase'), milestones: list('Milestone'), workItems: list('WorkItem'),
    suggestedRisks: list('Risk'),
  }, ['plan', 'phases', 'milestones', 'workItems', 'suggestedRisks']),
  CreatePhaseRequest: obj({ name: str, order: int, startDate: date, endDate: date }, ['name', 'order', 'startDate', 'endDate']),
  CreateMilestoneRequest: obj({ phaseId: uuid, name: str, dueDate: date }, ['phaseId', 'name', 'dueDate']),
  CreateDependencyRequest: obj({
    fromId: uuid, toId: uuid, type: en('finish_to_start', 'start_to_start'),
  }, ['fromId', 'toId']),
  UpdateDependencyRequest: obj({ status: en('active', 'blocked', 'resolved') }, ['status']),

  WorkItem: obj({
    id: uuid, tenantId: uuid, planId: uuid, phaseId: uuid, title: str, description: str,
    type: en('feature', 'deliverable', 'task'), status: en('backlog', 'in_progress', 'done'),
    priority: en('low', 'medium', 'high'), createdAt: dateTime, updatedAt: dateTime,
  }, ['id', 'tenantId', 'planId', 'title', 'type', 'status', 'priority']),
  CreateWorkItemRequest: obj({
    title: str, description: str, type: en('feature', 'deliverable', 'task'), phaseId: uuid,
    priority: en('low', 'medium', 'high'),
  }, ['title', 'type']),
  UpdateWorkItemRequest: obj({
    title: str, description: str, status: en('backlog', 'in_progress', 'done'), priority: en('low', 'medium', 'high'),
  }),

  Risk: obj({
    id: uuid, tenantId: uuid, planId: uuid, title: str, description: str,
    severity: en('low', 'medium', 'high', 'critical'), status: en('open', 'mitigated', 'closed'),
    raisedBy: uuid, createdAt: dateTime,
  }, ['id', 'tenantId', 'planId', 'title', 'severity', 'status']),
  Issue: obj({ id: uuid, planId: uuid, title: str, status: en('open', 'resolved'), createdAt: dateTime }, ['id', 'planId', 'title', 'status']),
  CreateRiskRequest: obj({ title: str, description: str, severity: en('low', 'medium', 'high', 'critical') }, ['title', 'severity']),
  CreateIssueRequest: obj({ title: str }, ['title']),
  UpdateRiskRequest: obj({
    title: str, description: str, severity: en('low', 'medium', 'high', 'critical'), status: en('open', 'mitigated', 'closed'),
  }),

  Notification: obj({
    id: uuid, tenantId: uuid, userId: uuid, type: str, title: str, body: str, relatedPlanId: uuid,
    read: { type: 'boolean' }, createdAt: dateTime,
  }, ['id', 'tenantId', 'userId', 'type', 'title', 'body', 'read', 'createdAt']),

  // AI Orchestrator (internal). Drafts carry no ids; ids are assigned when services persist the plan.
  PlanDraft: obj({
    name: str, goal: str, startDate: date, targetEndDate: date,
    phases: { type: 'array', items: obj({ name: str, order: int, startDate: date, endDate: date }) },
    milestones: { type: 'array', items: obj({ name: str, phaseOrder: int, dueDate: date }) },
    workItems: { type: 'array', items: obj({
      title: str, description: str, type: en('feature', 'deliverable', 'task'), priority: en('low', 'medium', 'high'), phaseOrder: int,
    }) },
    suggestedRisks: { type: 'array', items: obj({ title: str, description: str, severity: en('low', 'medium', 'high', 'critical') }) },
  }),
  GeneratePlanRequest: obj({
    goal: str, constraints: ref('PlanConstraints'), stakeholderNotes: str, programId: uuid,
  }, ['goal']),
  AdjustPlanRequest: obj({
    planId: uuid, signalType: en('scope_change', 'dependency_blocked', 'dependency_resolved', 'risk_raised'),
    signalPayload: anyObject,
  }, ['planId', 'signalType']),
  PlanAdjustmentProposal: obj({ summary: str, proposedChanges: anyObject }, ['summary', 'proposedChanges']),
  ChatRequest: obj({ planId: uuid, message: str, context: anyObject }, ['planId', 'message']),
  ChatResponse: obj({ reply: str }, ['reply']),
  SuggestRisksRequest: obj({ planId: uuid, context: anyObject }, ['planId']),
  SuggestRisksResponse: obj({
    risks: { type: 'array', items: obj({ title: str, description: str, severity: en('low', 'medium', 'high', 'critical') }) },
  }, ['risks']),
};


export const services: ServiceContract[] = [
  {
    id: 'identity', title: 'Pathwright Identity / Tenant Service', description: 'Users, tenants, memberships, auth context.',
    endpoints: [
      { method: 'post', path: '/auth/magic-link', operationId: 'requestMagicLink', summary: 'Request magic link', open: true, request: ref('MagicLinkRequest'), response: { status: 200, schema: ref('MagicLinkResponse') } },
      { method: 'post', path: '/auth/verify', operationId: 'verifyMagicLink', summary: 'Verify magic link / create session', open: true, request: ref('VerifyRequest'), response: { status: 200, schema: ref('VerifyResponse') } },
      { method: 'get', path: '/tenants/{tenantId}', operationId: 'getTenant', summary: 'Get tenant', response: { status: 200, schema: ref('Tenant') } },
      { method: 'get', path: '/tenants/{tenantId}/members', operationId: 'listMembers', summary: 'List members', response: { status: 200, schema: list('Member') } },
    ],
  },
  {
    id: 'program', title: 'Pathwright Program Service', description: 'Programs and high-level roll-ups.',
    endpoints: [
      { method: 'post', path: '/programs', operationId: 'createProgram', summary: 'Create program', request: ref('CreateProgramRequest'), response: { status: 201, schema: ref('Program') } },
      { method: 'get', path: '/programs', operationId: 'listPrograms', summary: 'List programs for tenant', response: { status: 200, schema: list('Program') } },
      { method: 'get', path: '/programs/{programId}', operationId: 'getProgram', summary: 'Get program', response: { status: 200, schema: ref('Program') } },
      { method: 'patch', path: '/programs/{programId}', operationId: 'updateProgram', summary: 'Update program', request: ref('UpdateProgramRequest'), response: { status: 200, schema: ref('Program') } },
    ],
  },
  {
    id: 'plan', title: 'Pathwright Plan / Project Service', description: 'Plans, phases, milestones, dependencies.',
    endpoints: [
      { method: 'post', path: '/plans', operationId: 'createPlan', summary: 'Create plan', request: ref('CreatePlanRequest'), response: { status: 201, schema: ref('Plan') } },
      { method: 'post', path: '/plans/generate', operationId: 'generatePlan', summary: 'ADDED: Generate and persist a plan (phases, milestones, work items, suggested risks) from a goal via the AI Orchestrator', request: ref('GeneratePlanCommand'), response: { status: 201, schema: ref('GeneratedPlan') } },
      { method: 'get', path: '/plans', operationId: 'listPlans', summary: 'ADDED: List plans for tenant (optionally by program)', query: [{ name: 'programId', schema: uuid }], response: { status: 200, schema: list('Plan') } },
      { method: 'get', path: '/plans/{planId}', operationId: 'getPlan', summary: 'Get plan with phases, milestones, dependencies', response: { status: 200, schema: ref('PlanDetail') } },
      { method: 'patch', path: '/plans/{planId}', operationId: 'updatePlan', summary: 'Update plan metadata or dates', request: ref('UpdatePlanRequest'), response: { status: 200, schema: ref('Plan') } },
      { method: 'post', path: '/plans/{planId}/phases', operationId: 'createPhase', summary: 'Add phase', request: ref('CreatePhaseRequest'), response: { status: 201, schema: ref('Phase') } },
      { method: 'post', path: '/plans/{planId}/milestones', operationId: 'createMilestone', summary: 'Add milestone', request: ref('CreateMilestoneRequest'), response: { status: 201, schema: ref('Milestone') } },
      { method: 'post', path: '/plans/{planId}/dependencies', operationId: 'createDependency', summary: 'Add dependency', request: ref('CreateDependencyRequest'), response: { status: 201, schema: ref('Dependency') } },
      { method: 'patch', path: '/plans/{planId}/dependencies/{dependencyId}', operationId: 'updateDependency', summary: 'ADDED: Change dependency status (publishes DependencyStatusChanged)', request: ref('UpdateDependencyRequest'), response: { status: 200, schema: ref('Dependency') } },
    ],
  },
  {
    id: 'work-item', title: 'Pathwright Work Item / Feature Service', description: 'Features, deliverables, work items.',
    endpoints: [
      { method: 'post', path: '/plans/{planId}/work-items', operationId: 'createWorkItem', summary: 'Create work item', request: ref('CreateWorkItemRequest'), response: { status: 201, schema: ref('WorkItem') } },
      { method: 'get', path: '/plans/{planId}/work-items', operationId: 'listWorkItems', summary: 'List work items for plan', response: { status: 200, schema: list('WorkItem') } },
      { method: 'patch', path: '/work-items/{workItemId}', operationId: 'updateWorkItem', summary: 'Update status, priority, or details', request: ref('UpdateWorkItemRequest'), response: { status: 200, schema: ref('WorkItem') } },
    ],
  },
  {
    id: 'risk', title: 'Pathwright Risk / Issue Service', description: 'Risks, issues, decisions.',
    endpoints: [
      { method: 'post', path: '/plans/{planId}/risks', operationId: 'raiseRisk', summary: 'Raise a risk (publishes RiskRaised)', request: ref('CreateRiskRequest'), response: { status: 201, schema: ref('Risk') } },
      { method: 'get', path: '/plans/{planId}/risks', operationId: 'listRisks', summary: 'List risks', response: { status: 200, schema: list('Risk') } },
      { method: 'post', path: '/plans/{planId}/issues', operationId: 'raiseIssue', summary: 'Raise an issue (publishes IssueRaised)', request: ref('CreateIssueRequest'), response: { status: 201, schema: ref('Issue') } },
      { method: 'patch', path: '/risks/{riskId}', operationId: 'updateRisk', summary: 'Update a risk', request: ref('UpdateRiskRequest'), response: { status: 200, schema: ref('Risk') } },
    ],
  },
  {
    id: 'ai-orchestrator', title: 'Pathwright AI Orchestrator (internal)', description: 'Plan generation, adjustment, chat, risk suggestions. Not exposed to the public internet; callers send X-Internal-Token.',
    endpoints: [
      { method: 'post', path: '/internal/ai/generate-plan', operationId: 'aiGeneratePlan', summary: 'Generate full plan draft from goal + constraints', internal: true, request: ref('GeneratePlanRequest'), response: { status: 200, schema: ref('PlanDraft') } },
      { method: 'post', path: '/internal/ai/adjust-plan', operationId: 'aiAdjustPlan', summary: 'Propose plan adjustments based on a signal', internal: true, request: ref('AdjustPlanRequest'), response: { status: 200, schema: ref('PlanAdjustmentProposal') } },
      { method: 'post', path: '/internal/ai/chat', operationId: 'aiChat', summary: 'Answer question or refine plan via chat', internal: true, request: ref('ChatRequest'), response: { status: 200, schema: ref('ChatResponse') } },
      { method: 'post', path: '/internal/ai/suggest-risks', operationId: 'aiSuggestRisks', summary: 'Proactively suggest risks for a plan', internal: true, request: ref('SuggestRisksRequest'), response: { status: 200, schema: ref('SuggestRisksResponse') } },
    ],
  },
  {
    id: 'notification', title: 'Pathwright Notification Service', description: 'Alerts and activity feeds.',
    endpoints: [
      { method: 'get', path: '/notifications', operationId: 'listNotifications', summary: 'List notifications for current user', response: { status: 200, schema: list('Notification') } },
      { method: 'post', path: '/notifications/{id}/read', operationId: 'markNotificationRead', summary: 'Mark as read', response: { status: 200, schema: ref('Notification') } },
    ],
  },
];

