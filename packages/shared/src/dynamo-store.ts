import type { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';
import { ApiError } from './errors';
import type { Item, Store } from './store';

export interface DynamoConfig {
  region: string;
  endpoint?: string;
  tableName: string;
}

async function makeClient(cfg: DynamoConfig) {
  const { DynamoDBClient } = await import('@aws-sdk/client-dynamodb');
  const { DynamoDBDocumentClient } = await import('@aws-sdk/lib-dynamodb');
  const local = Boolean(cfg.endpoint);
  const raw = new DynamoDBClient({
    region: cfg.region,
    endpoint: cfg.endpoint || undefined,
    // DynamoDB Local accepts any credentials.
    credentials: local
      ? {
          accessKeyId: process.env.AWS_ACCESS_KEY_ID || 'local',
          secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY || 'local',
        }
      : undefined,
  });
  return { raw, doc: DynamoDBDocumentClient.from(raw, { marshallOptions: { removeUndefinedValues: true } }) };
}

/** Create the single table (pk/sk, on-demand billing) if it does not exist. Intended for local dev. */
export async function ensureTable(cfg: DynamoConfig): Promise<void> {
  const { CreateTableCommand } = await import('@aws-sdk/client-dynamodb');
  const { raw } = await makeClient(cfg);
  try {
    await raw.send(
      new CreateTableCommand({
        TableName: cfg.tableName,
        BillingMode: 'PAY_PER_REQUEST',
        AttributeDefinitions: [
          { AttributeName: 'pk', AttributeType: 'S' },
          { AttributeName: 'sk', AttributeType: 'S' },
        ],
        KeySchema: [
          { AttributeName: 'pk', KeyType: 'HASH' },
          { AttributeName: 'sk', KeyType: 'RANGE' },
        ],
      }),
    );
  } catch (err) {
    if ((err as { name?: string }).name !== 'ResourceInUseException') throw err;
  }
}

export class DynamoStore implements Store {
  private constructor(
    private readonly doc: DynamoDBDocumentClient,
    private readonly table: string,
  ) {}

  static async create(cfg: DynamoConfig): Promise<DynamoStore> {
    const { doc } = await makeClient(cfg);
    return new DynamoStore(doc, cfg.tableName);
  }

  async put(item: Item, opts?: { ifNotExists?: boolean }): Promise<void> {
    const { PutCommand } = await import('@aws-sdk/lib-dynamodb');
    try {
      await this.doc.send(
        new PutCommand({
          TableName: this.table,
          Item: item,
          ...(opts?.ifNotExists ? { ConditionExpression: 'attribute_not_exists(pk)' } : {}),
        }),
      );
    } catch (err) {
      if ((err as { name?: string }).name === 'ConditionalCheckFailedException') {
        throw new ApiError('CONFLICT', 'Item already exists');
      }
      throw err;
    }
  }

  async get<T extends Item = Item>(pk: string, sk: string): Promise<T | undefined> {
    const { GetCommand } = await import('@aws-sdk/lib-dynamodb');
    const res = await this.doc.send(new GetCommand({ TableName: this.table, Key: { pk, sk } }));
    return res.Item as T | undefined;
  }

  async query<T extends Item = Item>(pk: string, skPrefix = ''): Promise<T[]> {
    const { QueryCommand } = await import('@aws-sdk/lib-dynamodb');
    const out: T[] = [];
    let startKey: Record<string, unknown> | undefined;
    do {
      const res = await this.doc.send(
        new QueryCommand({
          TableName: this.table,
          KeyConditionExpression: skPrefix ? 'pk = :pk AND begins_with(sk, :p)' : 'pk = :pk',
          ExpressionAttributeValues: skPrefix ? { ':pk': pk, ':p': skPrefix } : { ':pk': pk },
          ExclusiveStartKey: startKey,
        }),
      );
      out.push(...((res.Items ?? []) as T[]));
      startKey = res.LastEvaluatedKey;
    } while (startKey);
    return out;
  }

  async delete(pk: string, sk: string): Promise<void> {
    const { DeleteCommand } = await import('@aws-sdk/lib-dynamodb');
    await this.doc.send(new DeleteCommand({ TableName: this.table, Key: { pk, sk } }));
  }
}
