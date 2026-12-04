import { randomUUID } from 'node:crypto';
import { ApiError, type ErrorBody } from './errors';
import type { Logger } from './logger';

export type HttpMethod = 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';

export interface ApiRequest {
  method: string;
  path: string;
  /** Header names are lower-cased. */
  headers: Record<string, string>;
  query: Record<string, string>;
  body: unknown;
  params: Record<string, string>;
}

export interface ApiResponse {
  status: number;
  body?: unknown;
  headers?: Record<string, string>;
}

export type Handler = (req: ApiRequest) => Promise<ApiResponse>;
export interface Route { method: HttpMethod; path: string; handler: Handler }

export const ok = (body: unknown, status = 200): ApiResponse => ({ status, body });
export const created = (body: unknown): ApiResponse => ok(body, 201);

export function errorResponse(err: unknown, logger?: Logger, requestId?: string): ApiResponse {
  if (err instanceof ApiError) {
    return { status: err.status, body: err.toBody() satisfies ErrorBody };
  }
  logger?.error('request.unhandled_error', {
    requestId,
    error: err instanceof Error ? err.message : String(err),
    stack: err instanceof Error ? err.stack : undefined,
  });
  return { status: 500, body: { code: 'INTERNAL_ERROR', message: 'Unexpected error' } satisfies ErrorBody };
}

export function parseJsonBody(raw: string | undefined | null): unknown {
  if (!raw) return undefined;
  try {
    return JSON.parse(raw);
  } catch {
    throw new ApiError('VALIDATION_ERROR', 'Request body is not valid JSON');
  }
}

interface Compiled { route: Route; segments: string[] }

export class Router {
  private compiled: Compiled[] = [];

  constructor(private readonly logger: Logger) {}

  add(routes: Route[]): this {
    for (const route of routes) this.compiled.push({ route, segments: route.path.split('/').filter(Boolean) });
    return this;
  }

  private match(method: string, path: string): { route: Route; params: Record<string, string> } | undefined {
    const parts = path.split('/').filter(Boolean);
    // Prefer routes with the most literal segments so /plans/generate beats /plans/:planId.
    const candidates = this.compiled
      .filter((c) => c.route.method === method && c.segments.length === parts.length)
      .sort((a, b) => b.segments.filter((s) => !s.startsWith(':')).length - a.segments.filter((s) => !s.startsWith(':')).length);
    for (const c of candidates) {
      const params: Record<string, string> = {};
      let matched = true;
      for (let i = 0; i < c.segments.length; i++) {
        const seg = c.segments[i]!;
        const part = parts[i]!;
        if (seg.startsWith(':')) params[seg.slice(1)] = decodeURIComponent(part);
        else if (seg !== part) { matched = false; break; }
      }
      if (matched) return { route: c.route, params };
    }
    return undefined;
  }

  async handle(input: Omit<ApiRequest, 'params'>): Promise<ApiResponse> {
    const requestId = randomUUID();
    const started = Date.now();
    const log = this.logger.child({ requestId });
    let res: ApiResponse;
    try {
      const m = this.match(input.method.toUpperCase(), input.path);
      if (!m) throw new ApiError('NOT_FOUND', `No route for ${input.method} ${input.path}`);
      res = await m.route.handler({ ...input, params: m.params });
    } catch (err) {
      res = errorResponse(err, log, requestId);
    }
    log.info('request.completed', {
      method: input.method, path: input.path, status: res.status, durationMs: Date.now() - started,
    });
    return { ...res, headers: { ...res.headers, 'x-request-id': requestId } };
  }
}
