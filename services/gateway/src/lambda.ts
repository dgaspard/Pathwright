// AWS Lambda entry point for API Gateway HTTP API (payload format 2.0). One Lambda serves all services.
import { errorResponse, loadConfig, parseJsonBody } from '@pathwright/shared';
import { createApp, type App } from './app';

interface HttpApiEvent {
  rawPath: string;
  rawQueryString?: string;
  headers?: Record<string, string>;
  queryStringParameters?: Record<string, string>;
  requestContext: { http: { method: string } };
  body?: string;
  isBase64Encoded?: boolean;
}

let appPromise: Promise<App> | undefined;

export async function handler(event: HttpApiEvent) {
  appPromise ??= createApp({ config: loadConfig() });
  const app = await appPromise;
  try {
    const raw = event.body ? (event.isBase64Encoded ? Buffer.from(event.body, 'base64').toString('utf8') : event.body) : undefined;
    const headers = Object.fromEntries(Object.entries(event.headers ?? {}).map(([k, v]) => [k.toLowerCase(), v]));
    const out = await app.handle({
      method: event.requestContext.http.method, path: event.rawPath, headers,
      query: event.queryStringParameters ?? {}, body: parseJsonBody(raw),
    });
    return {
      statusCode: out.status, headers: { 'content-type': 'application/json', ...out.headers },
      body: out.body === undefined ? '' : JSON.stringify(out.body),
    };
  } catch (err) {
    const out = errorResponse(err, app.logger);
    return { statusCode: out.status, headers: { 'content-type': 'application/json' }, body: JSON.stringify(out.body) };
  }
}
