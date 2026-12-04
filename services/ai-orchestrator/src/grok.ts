import {
  ApiError, addDays, splitDuration,
  type AdjustPlanRequest, type AiOrchestrator, type ChatRequest, type ChatResponse, type Config, type GeneratePlanRequest, type Logger,
  type PlanAdjustmentProposal, type PlanContext, type PlanDraft, type SuggestRisksRequest, type SuggestRisksResponse,
  PRIORITIES, SEVERITIES, WORK_ITEM_TYPES,
} from '@pathwright/shared';
import { CHAT_SYSTEM_PROMPT, PLAN_SYSTEM_PROMPT } from './prompts';
import { generatePlanDraft, PlaceholderOrchestrator, todayIso } from './placeholder';

interface GrokPlan {
  phases: { name: string; weeks: number }[];
  milestones: { name: string; phaseOrder: number }[];
  workItems: PlanDraft['workItems'];
  suggestedRisks: PlanDraft['suggestedRisks'];
}

/** Grok (xAI) implementation. Generation and chat call the API; adjust/suggest reuse the placeholder for now. */
export class GrokOrchestrator implements AiOrchestrator {
  private readonly fallback = new PlaceholderOrchestrator();

  constructor(
    private readonly config: Config,
    private readonly logger: Logger,
  ) {}

  private async complete(system: string, user: string, json: boolean): Promise<string> {
    if (!this.config.grokApiKey) throw new ApiError('BAD_GATEWAY', 'GROK_API_KEY is not set');
    const res = await fetch(`${this.config.grokBaseUrl}/chat/completions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${this.config.grokApiKey}` },
      body: JSON.stringify({
        model: this.config.grokModel,
        messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
        ...(json ? { response_format: { type: 'json_object' } } : {}),
      }),
    });
    if (!res.ok) throw new ApiError('BAD_GATEWAY', `Grok request failed with status ${res.status}`);
    const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
    const content = data.choices?.[0]?.message?.content;
    if (!content) throw new ApiError('BAD_GATEWAY', 'Grok returned an empty response');
    return content;
  }

  async generatePlan(req: GeneratePlanRequest): Promise<PlanDraft> {
    try {
      const raw = await this.complete(PLAN_SYSTEM_PROMPT, JSON.stringify(req), true);
      return this.toDraft(req, JSON.parse(raw) as GrokPlan);
    } catch (err) {
      // Exploration-friendly: never block plan creation on AI trouble.
      this.logger.warn('ai.grok_generate_failed_using_placeholder', { error: err instanceof Error ? err.message : String(err) });
      return generatePlanDraft(req);
    }
  }

  private toDraft(req: GeneratePlanRequest, g: GrokPlan): PlanDraft {
    if (!Array.isArray(g.phases) || g.phases.length === 0) throw new Error('no phases');
    const startDate = req.constraints?.startDate ?? todayIso();
    const totalDays = Math.max(7 * g.phases.reduce((a, p) => a + Math.max(1, Number(p.weeks) || 1), 0), g.phases.length);
    const lengths = splitDuration(totalDays, g.phases.map((p) => Math.max(1, Number(p.weeks) || 1)));
    let cursor = startDate;
    const phases = g.phases.map((p, i) => {
      const start = cursor;
      const end = addDays(start, lengths[i]! - 1);
      cursor = addDays(end, 1);
      return { name: String(p.name), order: i + 1, startDate: start, endDate: end };
    });
    const inRange = (n: number) => Number.isInteger(n) && n >= 1 && n <= phases.length;
    return {
      name: req.goal.slice(0, 60), goal: req.goal, startDate, targetEndDate: addDays(startDate, totalDays - 1), phases,
      milestones: g.milestones.filter((m) => inRange(m.phaseOrder)).map((m) => ({
        name: String(m.name), phaseOrder: m.phaseOrder, dueDate: phases[m.phaseOrder - 1]!.endDate,
      })),
      workItems: g.workItems.filter((w) => inRange(w.phaseOrder)).map((w) => ({
        title: String(w.title), description: String(w.description ?? ''), phaseOrder: w.phaseOrder,
        type: WORK_ITEM_TYPES.includes(w.type) ? w.type : 'task',
        priority: PRIORITIES.includes(w.priority) ? w.priority : 'medium',
      })),
      suggestedRisks: g.suggestedRisks.map((r) => ({
        title: String(r.title), description: String(r.description ?? ''),
        severity: SEVERITIES.includes(r.severity) ? r.severity : 'medium',
      })),
    };
  }

  adjustPlan(req: AdjustPlanRequest, plan?: PlanContext): Promise<PlanAdjustmentProposal> {
    return this.fallback.adjustPlan(req, plan);
  }

  async chat(req: ChatRequest, plan?: PlanContext): Promise<ChatResponse> {
    try {
      return { reply: await this.complete(CHAT_SYSTEM_PROMPT, JSON.stringify({ plan, message: req.message }), false) };
    } catch (err) {
      this.logger.warn('ai.grok_chat_failed_using_placeholder', { error: err instanceof Error ? err.message : String(err) });
      return this.fallback.chat(req, plan);
    }
  }

  suggestRisks(req: SuggestRisksRequest, plan?: PlanContext): Promise<SuggestRisksResponse> {
    return this.fallback.suggestRisks(req, plan);
  }
}
