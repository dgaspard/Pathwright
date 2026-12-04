import { setWorldConstructor, Before, type IWorldOptions } from '@cucumber/cucumber';
import { createApp, type App } from '@pathwright/gateway';
import { createLogger, loadConfig, MemoryStore, type ApiResponse, type Role } from '@pathwright/shared';

// Keep scenario output readable; set LOG_LEVEL=info to see every request/event.
process.env.LOG_LEVEL ??= 'warn';

interface Actor { id: string; email: string; name: string; role: Role }

/**
 * BDD world. Steps are thin: they only call the public API surface (the same router the HTTP server and Lambda use).
 * Default store is in-memory so `npm run test:bdd` needs no Docker. Use BDD_STORE=dynamodb to run against
 * DynamoDB Local (docker-compose up) with an isolated table prefix per run.
 */
export class PathwrightWorld {
  app!: App;
  tenantId!: string;
  programId!: string;
  planId?: string;
  actors: Record<string, Actor> = {};
  lastResponse?: ApiResponse;

  constructor(_options: IWorldOptions) {}

  async init(): Promise<void> {
    const base = loadConfig();
    const useDynamo = process.env.BDD_STORE === 'dynamodb';
    const config = useDynamo
      ? { ...base, storeKind: 'dynamodb' as const, dynamoEndpoint: base.dynamoEndpoint ?? 'http://localhost:8000',
          tableName: `${base.tablePrefix}-bdd-${Date.now()}` }
      : { ...base, storeKind: 'memory' as const, authMode: 'local' as const, aiProvider: 'placeholder' as const };
    let store = new MemoryStore() as import('@pathwright/shared').Store;
    if (useDynamo) {
      const { DynamoStore, ensureTable } = await import('@pathwright/shared/dynamo-store');
      const cfg = { region: config.region, endpoint: config.dynamoEndpoint, tableName: config.tableName };
      await ensureTable(cfg);
      store = await DynamoStore.create(cfg);
    }
    this.app = await createApp({ config, store, logger: createLogger({ app: 'bdd' }) });
  }

  /** Call the API as one of the scenario's actors. */
  async api(actor: string, method: string, path: string, body?: unknown): Promise<ApiResponse> {
    const a = this.actors[actor];
    if (!a) throw new Error(`Unknown actor '${actor}'`);
    this.lastResponse = await this.app.handle({
      method, path, query: {}, body,
      headers: { authorization: `Bearer ${this.app.issueToken(a)}`, 'x-tenant-id': this.tenantId },
    });
    return this.lastResponse;
  }
}

setWorldConstructor(PathwrightWorld);

Before(async function (this: PathwrightWorld) {
  await this.init();
});
