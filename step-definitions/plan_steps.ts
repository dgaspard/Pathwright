import { Given, Then, When } from '@cucumber/cucumber';
import assert from 'node:assert/strict';
import type { PathwrightWorld } from './support/world';

interface GeneratedPlan {
  plan: { id: string; programId: string };
  phases: unknown[];
  milestones: unknown[];
  workItems: unknown[];
}

When('I submit a goal and basic constraints', async function (this: PathwrightWorld) {
  const res = await this.api('pm', 'POST', '/plans/generate', {
    programId: this.programId,
    goal: 'Modernize the benefits enrollment portal',
    constraints: { timelineWeeks: 12, teamSize: 6, techStack: ['Next.js', 'DynamoDB'] },
  });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  this.planId = (res.body as GeneratedPlan).plan.id;
});

Given('a plan exists for the current tenant', async function (this: PathwrightWorld) {
  const res = await this.api('pm', 'POST', '/plans/generate', {
    programId: this.programId, goal: 'Launch the partner onboarding workflow', constraints: { timelineWeeks: 8 },
  });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  this.planId = (res.body as GeneratedPlan).plan.id;
});

Then('a plan is created with phases and milestones', async function (this: PathwrightWorld) {
  assert.ok(this.planId, 'a plan id should have been captured');
  const res = await this.api('pm', 'GET', `/plans/${this.planId}`);
  assert.equal(res.status, 200);
  const detail = res.body as { phases: unknown[]; milestones: unknown[] };
  assert.ok(detail.phases.length >= 3, `expected at least 3 phases, got ${detail.phases.length}`);
  assert.ok(detail.milestones.length >= 1, 'expected at least one milestone');
  const items = await this.api('pm', 'GET', `/plans/${this.planId}/work-items`);
  assert.ok((items.body as unknown[]).length > 0, 'expected generated work items');
});

Then('the plan is visible in the plan list', async function (this: PathwrightWorld) {
  const res = await this.api('pm', 'GET', '/plans');
  assert.equal(res.status, 200);
  const ids = (res.body as { id: string }[]).map((p) => p.id);
  assert.ok(ids.includes(this.planId!), 'generated plan should appear in GET /plans');
});
