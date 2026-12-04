import type { Config } from '@pathwright/shared';

/** Create the DynamoDB table when pointing at DynamoDB Local (an endpoint is configured). */
export async function ensureTableIfLocal(config: Config): Promise<void> {
  if (config.storeKind !== 'dynamodb' || !config.dynamoEndpoint) return;
  const { ensureTable } = await import('@pathwright/shared/dynamo-store');
  await ensureTable({ region: config.region, endpoint: config.dynamoEndpoint, tableName: config.tableName });
}
