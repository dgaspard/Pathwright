import {
  CognitoTokenVerifier, createLogger, LocalEventBus, LocalTokenService, loadConfig, MemoryStore, Router,
  type ApiRequest, type ApiResponse, type Config, type Logger, type Store, type TokenVerifier,
} from '@pathwright/shared';
import { createIdentityService } from '@pathwright/identity';
import { createProgramService } from '@pathwright/program';
import { createPlanService } from '@pathwright/plan';
import { createWorkItemService } from '@pathwright/work-item';
import { createRiskService } from '@pathwright/risk';
import { createAiOrchestratorService } from '@pathwright/ai-orchestrator';
import { createNotificationService } from '@pathwright/notification';

export interface AppOptions {
  config?: Config;
  store?: Store;
  logger?: Logger;
}

export async function createStore(config: Config): Promise<Store> {
  if (config.storeKind === 'dynamodb') {
    const { DynamoStore } = await import('@pathwright/shared/dynamo-store');
    return DynamoStore.create({ region: config.region, endpoint: config.dynamoEndpoint, tableName: config.tableName });
  }
  return new MemoryStore();
}

/**
 * Composition root. In the base project all services run in one process behind one router
 * (a single "gateway" Lambda in AWS). Each service only depends on injected ports, so it can be
 * split into its own Lambda later without code changes.
 */
export async function createApp(opts: AppOptions = {}) {
  const config = opts.config ?? loadConfig();
  const logger = opts.logger ?? createLogger({ app: 'pathwright' });
  const store = opts.store ?? (await createStore(config));
  const events = new LocalEventBus(logger.child({ component: 'event-bus' }));

  const localTokens = config.authMode === 'local' ? new LocalTokenService(config.localAuthSecret) : undefined;
  const tokens: TokenVerifier = localTokens ?? new CognitoTokenVerifier(config.cognito);
  const base = { store, tokens, events, logger };

  const identity = createIdentityService({ ...base, config, localTokens, logger: logger.child({ service: 'identity' }) });
  const program = createProgramService({ ...base, logger: logger.child({ service: 'program' }) });
  const workItems = createWorkItemService({ ...base, logger: logger.child({ service: 'work-item' }) });
  const risks = createRiskService({ ...base, logger: logger.child({ service: 'risk' }) });
  const ai = createAiOrchestratorService({ store, events, config, logger: logger.child({ service: 'ai-orchestrator' }) });
  const plan = createPlanService({ ...base, logger: logger.child({ service: 'plan' }) }, { ai: ai.orchestrator, workItems, risks });
  const notification = createNotificationService({ ...base, logger: logger.child({ service: 'notification' }) });

  // Choreography: services react to events; commands/queries stay synchronous.
  ai.registerReactions();
  notification.registerReactions(events);

  const router = new Router(logger.child({ component: 'router' })).add([
    ...identity.routes, ...program.routes, ...plan.routes, ...workItems.routes, ...risks.routes, ...ai.routes, ...notification.routes,
  ]);

  return {
    config, store, events, logger, router, identity,
    handle: (req: Omit<ApiRequest, 'params'>): Promise<ApiResponse> => router.handle(req),
    /** Local/dev/test only: mint a token without going through the magic-link flow. */
    issueToken(user: { id: string; email: string }): string {
      if (!localTokens) throw new Error('issueToken is only available when AUTH_MODE=local');
      return localTokens.issue({ sub: user.id, email: user.email });
    },
  };
}

export type App = Awaited<ReturnType<typeof createApp>>;
