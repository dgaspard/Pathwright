// PLACEHOLDER prompts only. Production-quality prompt templates are deliberately deferred
// (see base-project-decisions.md: "Defer detailed, production-quality prompt templates").

export const PLAN_SYSTEM_PROMPT = `You are Pathwright's planning assistant.
Given a goal and constraints, return ONLY a JSON object with this shape:
{"phases":[{"name":string,"weeks":number}],
 "milestones":[{"name":string,"phaseOrder":number}],
 "workItems":[{"title":string,"description":string,"type":"feature"|"deliverable"|"task","priority":"low"|"medium"|"high","phaseOrder":number}],
 "suggestedRisks":[{"title":string,"description":string,"severity":"low"|"medium"|"high"|"critical"}]}
phaseOrder is 1-based. Keep it short and realistic.`;

export const CHAT_SYSTEM_PROMPT =
  'You are Pathwright\'s planning assistant. Answer briefly using the plan context provided. (placeholder prompt)';
