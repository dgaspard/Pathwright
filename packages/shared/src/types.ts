// Domain models. Source of truth: pathwright-solution-architecture.md.

export type Role = 'admin' | 'pm' | 'member' | 'viewer';
export const ROLES: readonly Role[] = ['admin', 'pm', 'member', 'viewer'];

export interface Tenant { id: string; name: string; createdAt: string }
export interface User { id: string; email: string; name: string }
export interface Membership { userId: string; tenantId: string; role: Role }

export type ProgramStatus = 'active' | 'on_hold' | 'completed';
export const PROGRAM_STATUSES: readonly ProgramStatus[] = ['active', 'on_hold', 'completed'];
export interface Program {
  id: string; tenantId: string; name: string; description: string;
  status: ProgramStatus; createdAt: string; updatedAt: string;
}

export type PlanStatus = 'draft' | 'active' | 'completed';
export const PLAN_STATUSES: readonly PlanStatus[] = ['draft', 'active', 'completed'];
export interface Plan {
  id: string; tenantId: string; programId: string; name: string; goal: string;
  status: PlanStatus; startDate?: string; targetEndDate?: string;
  createdAt: string; updatedAt: string;
}
export interface Phase { id: string; planId: string; name: string; order: number; startDate: string; endDate: string }
export type MilestoneStatus = 'pending' | 'completed' | 'missed';
export const MILESTONE_STATUSES: readonly MilestoneStatus[] = ['pending', 'completed', 'missed'];
export interface Milestone {
  id: string; planId: string; phaseId: string; name: string; dueDate: string; status: MilestoneStatus;
}
export type DependencyType = 'finish_to_start' | 'start_to_start';
export type DependencyStatus = 'active' | 'blocked' | 'resolved';
export const DEPENDENCY_TYPES: readonly DependencyType[] = ['finish_to_start', 'start_to_start'];
export const DEPENDENCY_STATUSES: readonly DependencyStatus[] = ['active', 'blocked', 'resolved'];
export interface Dependency {
  id: string; planId: string; fromId: string; toId: string; type: DependencyType; status: DependencyStatus;
}

export type WorkItemType = 'feature' | 'deliverable' | 'task';
export type WorkItemStatus = 'backlog' | 'in_progress' | 'done';
export type Priority = 'low' | 'medium' | 'high';
export const WORK_ITEM_TYPES: readonly WorkItemType[] = ['feature', 'deliverable', 'task'];
export const WORK_ITEM_STATUSES: readonly WorkItemStatus[] = ['backlog', 'in_progress', 'done'];
export const PRIORITIES: readonly Priority[] = ['low', 'medium', 'high'];
export interface WorkItem {
  id: string; tenantId: string; planId: string; phaseId?: string; title: string; description: string;
  type: WorkItemType; status: WorkItemStatus; priority: Priority; createdAt: string; updatedAt: string;
}

export type Severity = 'low' | 'medium' | 'high' | 'critical';
export type RiskStatus = 'open' | 'mitigated' | 'closed';
export const SEVERITIES: readonly Severity[] = ['low', 'medium', 'high', 'critical'];
export const RISK_STATUSES: readonly RiskStatus[] = ['open', 'mitigated', 'closed'];
export interface Risk {
  id: string; tenantId: string; planId: string; title: string; description: string;
  severity: Severity; status: RiskStatus; raisedBy: string; createdAt: string;
}
export interface Issue { id: string; planId: string; title: string; status: 'open' | 'resolved'; createdAt: string }

export interface Notification {
  id: string; tenantId: string; userId: string; type: string; title: string; body: string;
  relatedPlanId?: string; read: boolean; createdAt: string;
}

export interface NewRisk { title: string; description?: string; severity: Severity }
