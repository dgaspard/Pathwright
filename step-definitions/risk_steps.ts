import { Then, When } from '@cucumber/cucumber';
import assert from 'node:assert/strict';
import type { PathwrightWorld } from './support/world';

When('the team member raises a high-severity risk on the plan', async function (this: PathwrightWorld) {
  const res = await this.api('member', 'POST', `/plans/${this.planId}/risks`, {
    title: 'Key SME unavailable', description: 'Our only data architect is on leave for the Build phase.', severity: 'high',
  });
  assert.equal(res.status, 201, JSON.stringify(res.body));
});

Then('a {word} event is published', function (this: PathwrightWorld, eventType: string) {
  const match = this.app.events.published.find((e) => e.eventType === eventType && e.planId === this.planId);
  assert.ok(match, `expected a ${eventType} event; saw: ${this.app.events.published.map((e) => e.eventType).join(', ')}`);
});

Then('the project manager receives a notification', async function (this: PathwrightWorld) {
  const res = await this.api('pm', 'GET', '/notifications');
  assert.equal(res.status, 200);
  const notes = res.body as { type: string; relatedPlanId?: string }[];
  assert.ok(
    notes.some((n) => n.type === 'PlanAdjustmentProposed' && n.relatedPlanId === this.planId),
    'PM should be notified about the proposed adjustment',
  );
});
