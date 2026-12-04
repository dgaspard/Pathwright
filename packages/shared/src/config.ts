export interface Config {
  nodeEnv: string;
  region: string;
  tablePrefix: string;
  tableName: string;
  dynamoEndpoint?: string;
  storeKind: 'memory' | 'dynamodb';
  authMode: 'local' | 'cognito';
  localAuthSecret: string;
  cognito: { userPoolId?: string; clientId?: string };
  aiProvider: 'placeholder' | 'grok';
  grokApiKey?: string;
  grokModel: string;
  grokBaseUrl: string;
  internalToken: string;
  apiPort: number;
  webBaseUrl: string;
}

type Env = Record<string, string | undefined>;

/** Load .env from the repo root (Node >= 20.12). Existing environment variables win. */
export function loadDotEnv(path = '.env'): void {
  try {
    (process as unknown as { loadEnvFile?: (p: string) => void }).loadEnvFile?.(path);
  } catch {
    /* no .env file: fine */
  }
}

export function loadConfig(env: Env = process.env): Config {
  const prefix = env.DYNAMODB_TABLE_PREFIX || 'pathwright-dev';
  const endpoint = env.DYNAMODB_ENDPOINT || undefined;
  const storeKind =
    env.STORE === 'memory' || env.STORE === 'dynamodb' ? env.STORE : endpoint ? 'dynamodb' : 'memory';
  return {
    nodeEnv: env.NODE_ENV || 'development',
    region: env.AWS_REGION || 'us-east-1',
    tablePrefix: prefix,
    tableName: `${prefix}-main`,
    dynamoEndpoint: endpoint,
    storeKind,
    authMode: env.AUTH_MODE === 'cognito' ? 'cognito' : 'local',
    localAuthSecret: env.LOCAL_AUTH_SECRET || 'change-me-local-dev-only',
    cognito: { userPoolId: env.COGNITO_USER_POOL_ID || undefined, clientId: env.COGNITO_CLIENT_ID || undefined },
    aiProvider: env.AI_PROVIDER === 'grok' ? 'grok' : 'placeholder',
    grokApiKey: env.GROK_API_KEY || undefined,
    grokModel: env.GROK_MODEL || 'grok-4',
    grokBaseUrl: env.GROK_BASE_URL || 'https://api.x.ai/v1',
    internalToken: env.INTERNAL_API_TOKEN || 'dev-internal-token',
    apiPort: Number(env.API_PORT || 4000),
    webBaseUrl: env.NEXT_PUBLIC_API_URL || 'http://localhost:3000',
  };
}
