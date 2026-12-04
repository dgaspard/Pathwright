import { Given } from '@cucumber/cucumber';
import assert from 'node:assert/strict';
import type { PathwrightWorld } from './support/world';

Given('I am an authenticated project manager in a tenant', async function (this: PathwrightWorld) {
  const { tenant, users } = await this.app.identity.provisionTenant({
    tenantName: 'Acme Corp', members: [{ email: 'pm@acme.test', name: 'Penny Manager', role: 'pm' }],
  });
  this.tenantId = tenant.id;
  this.actors.pm = users[0]!;

  const program = await this.api('pm', 'POST', '/programs', { name: 'Benefits Modernization', description: 'Demo program' });
  assert.equal(program.status, 201);
  this.programId = (program.body as { id: string }).id;
});

Given('a team member belongs to the tenant', async function (this: PathwrightWorld) {
  // provisionTenant with an existing tenantId only adds members.
  const { users } = await this.app.identity.provisionTenant({
    tenantId: this.tenantId, tenantName: 'Acme Corp',
    members: [{ email: 'dev@acme.test', name: 'Dev Member', role: 'member' }],
  });
  this.actors.member = users[0]!;
});
