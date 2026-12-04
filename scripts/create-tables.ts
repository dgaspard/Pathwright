// Creates the single DynamoDB table (on-demand) when using DynamoDB Local. Safe to re-run.
import { loadConfig, loadDotEnv } from '../packages/shared/src';

loadDotEnv();
const config = loadConfig();
if (config.storeKind !== 'dynamodb') {
  console.error('Set DYNAMODB_ENDPOINT (e.g. http://localhost:8000) in .env to use DynamoDB Local.');
  process.exit(1);
}
const { ensureTable } = await import('../packages/shared/src/dynamo-store');
await ensureTable({ region: config.region, endpoint: config.dynamoEndpoint, tableName: config.tableName });
console.log(`Table ready: ${config.tableName}${config.dynamoEndpoint ? ` @ ${config.dynamoEndpoint}` : ''}`);
