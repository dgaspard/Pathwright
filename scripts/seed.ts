// Seeds one tenant, three users, one program, one AI-generated (placeholder) plan with phases/milestones/work items,
// and an explicit high-severity risk. Idempotent: skips if the demo tenant already exists.
import { loadConfig, loadDotEnv, SK, tenantPk } from '../packages/shared/src';
import { createApp } from '../services/gateway/src';
import { ensureTableIfLocal } from '../services/gateway/src/bootstrap';

export const DEMO_TENANT_ID = '00000000-0000-4000-8000-000000000001';

loadDotEnv();
const config = loadConfig();
if (config.storeKind !== 'dynamodb') {
  console.error('Seeding needs a persistent store. Set DYNAMODB_ENDPOINT in .env (docker-compose up) and retry.');
  process.exit(1);
}
await ensureTableIfLocal(config);
const app = await createApp({ config });

if (await app.store.get(tenantPk(DEMO_TENANT_ID), SK.tenant)) {
  console.log('Demo tenant already exists; nothing to do.');
  process.exit(0);
}

const { tenant, users } = await app.identity.provisionTenant({
  tenantId: DEMO_TENANT_ID,
  tenantName: 'Pathwright Demo Org',
  members: [
    { email: 'pm@pathwright.dev', name: 'Penny Manager', role: 'pm' },
    { email: 'dev@pathwright.dev', name: 'Devon Engineer', role: 'member' },
    { email: 'viewer@pathwright.dev', name: 'Vic Leadership', role: 'viewer' },
  ],
});
const [pm, dev] = [users[0]!, users[1]!];

async function call(actor: typeof pm, method: string, path: string, body?: unknown) {
  const res = await app.handle({
    method, path, query: {}, body,
    headers: { authorization: `Bearer ${app.issueToken(actor)}`, 'x-tenant-id': tenant.id },
  });
  if (res.status >= 300) throw new Error(`${method} ${path} -> ${res.status} ${JSON.stringify(res.body)}`);
  return res.body as any; // eslint-disable-line @typescript-eslint/no-explicit-any
}

const program = await call(pm, 'POST', '/programs', {
  name: 'Benefits Modernization', description: 'Modernize the federal benefits enrollment experience.',
});
const generated = await call(pm, 'POST', '/plans/generate', {
  programId: program.id,
  goal: 'Modernize the benefits enrollment portal',
  stakeholderNotes: 'Leadership wants a pilot before the next open-enrollment season.',
  constraints: { timelineWeeks: 16, teamSize: 8, techStack: ['Next.js', 'DynamoDB'], budget: '$1.2M' },
});
await call(dev, 'POST', `/plans/${generated.plan.id}/risks`, {
  title: 'Key SME availability',
  description: 'The only benefits-policy SME is unavailable during the Build phase.',
  severity: 'high',
});

console.log(`
Seed complete.
  Tenant:   ${tenant.name} (${tenant.id})
  Program:  ${program.name}
  Plan:     ${generated.plan.name}: ${generated.phases.length} phases, ${generated.milestones.length} milestones, ${generated.workItems.length} work items
  Risks:    ${generated.suggestedRisks.length} AI-suggested + 1 raised (high)

Sign in at http://localhost:3000/login as pm@pathwright.dev
(the 6-digit code is shown in the login form in local mode, and printed in the API log).
`);
