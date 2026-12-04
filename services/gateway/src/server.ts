// Local development API server (plain node:http). In AWS the same router runs inside Lambda (see lambda.ts).
import { createServer } from 'node:http';
import { ensureTableIfLocal } from './bootstrap';
import { createApp } from './app';
import { errorResponse, loadConfig, loadDotEnv, parseJsonBody } from '@pathwright/shared';

loadDotEnv();
const config = loadConfig();
await ensureTableIfLocal(config);
const app = await createApp({ config });

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'authorization,content-type,x-tenant-id,x-internal-token',
  'access-control-allow-methods': 'GET,POST,PATCH,OPTIONS',
};

const server = createServer(async (req, res) => {
  const send = (status: number, body: unknown, headers: Record<string, string> = {}) => {
    res.writeHead(status, { 'content-type': 'application/json', ...CORS, ...headers });
    res.end(body === undefined ? '' : JSON.stringify(body));
  };
  if (req.method === 'OPTIONS') return send(204, undefined);
  try {
    const chunks: Buffer[] = [];
    for await (const c of req) chunks.push(c as Buffer);
    const url = new URL(req.url ?? '/', 'http://localhost');
    const headers: Record<string, string> = {};
    for (const [k, v] of Object.entries(req.headers)) if (typeof v === 'string') headers[k.toLowerCase()] = v;
    const out = await app.handle({
      method: req.method ?? 'GET', path: url.pathname, headers,
      query: Object.fromEntries(url.searchParams), body: parseJsonBody(Buffer.concat(chunks).toString('utf8')),
    });
    send(out.status, out.body, out.headers);
  } catch (err) {
    const out = errorResponse(err, app.logger);
    send(out.status, out.body);
  }
});

server.listen(config.apiPort, () => {
  app.logger.info('api.listening', { port: config.apiPort, store: config.storeKind, authMode: config.authMode, ai: config.aiProvider });
});
