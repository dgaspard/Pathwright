// Single-table key design. Every tenant-owned item lives under pk = TENANT#<tenantId>,
// so a tenant can only ever read its own partition (tenant isolation by construction).
export const tenantPk = (tenantId: string) => `TENANT#${tenantId}`;
export const userPk = (userId: string) => `USER#${userId}`;
export const emailPk = (email: string) => `EMAIL#${email.toLowerCase()}`;
export const magicPk = (email: string) => `MAGIC#${email.toLowerCase()}`;

export const SK = {
  tenant: 'TENANT',
  member: (userId: string) => `MEMBER#${userId}`,
  memberPrefix: 'MEMBER#',
  program: (id: string) => `PROGRAM#${id}`,
  programPrefix: 'PROGRAM#',
  plan: (id: string) => `PLAN#${id}`,
  planPrefix: 'PLAN#',
  phase: (id: string) => `PHASE#${id}`,
  phasePrefix: 'PHASE#',
  milestone: (id: string) => `MILESTONE#${id}`,
  milestonePrefix: 'MILESTONE#',
  dependency: (id: string) => `DEPENDENCY#${id}`,
  dependencyPrefix: 'DEPENDENCY#',
  workItem: (id: string) => `WORKITEM#${id}`,
  workItemPrefix: 'WORKITEM#',
  risk: (id: string) => `RISK#${id}`,
  riskPrefix: 'RISK#',
  issue: (id: string) => `ISSUE#${id}`,
  issuePrefix: 'ISSUE#',
  notification: (userId: string, id: string) => `NOTIFICATION#${userId}#${id}`,
  notificationPrefix: (userId: string) => `NOTIFICATION#${userId}#`,
};
