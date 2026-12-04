// Generates openapi/<service>.openapi.{json,yaml} from packages/shared/src/contracts.ts.
// Usage: npm run openapi
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { schemas, services, type Endpoint, type Schema, type ServiceContract } from '../packages/shared/src/contracts';

const outDir = join(process.cwd(), 'openapi');

function collectRefs(node: unknown, found: Set<string>): void {
  if (Array.isArray(node)) return node.forEach((n) => collectRefs(n, found));
  if (node && typeof node === 'object') {
    for (const [k, v] of Object.entries(node)) {
      if (k === '$ref' && typeof v === 'string' && v.includes('/schemas/')) {
        const name = v.split('/').pop()!;
        if (!found.has(name)) {
          found.add(name);
          collectRefs(schemas[name], found);
        }
      } else collectRefs(v, found);
    }
  }
}

function pathParams(path: string) {
  return [...path.matchAll(/\{(\w+)\}/g)].map((m) => ({
    name: m[1]!, in: 'path', required: true, schema: { type: 'string', format: 'uuid' },
  }));
}

function operation(ep: Endpoint) {
  const errors = ['400', '401', '403', '404'];
  const responses: Record<string, unknown> = {
    [String(ep.response.status)]: {
      description: 'Success',
      content: { 'application/json': { schema: ep.response.schema } },
    },
  };
  for (const code of errors) {
    if (ep.open && (code === '403' || code === '404')) continue;
    responses[code] = { description: 'Error', content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } };
  }
  const parameters: unknown[] = [];
  if (!ep.open && !ep.internal) parameters.push({ $ref: '#/components/parameters/TenantId' });
  if (ep.internal) parameters.push({ $ref: '#/components/parameters/InternalToken' });
  parameters.push(...pathParams(ep.path));
  for (const q of ep.query ?? []) parameters.push({ name: q.name, in: 'query', required: false, schema: q.schema });
  return {
    operationId: ep.operationId,
    summary: ep.summary,
    ...(ep.open || ep.internal ? { security: [] } : {}),
    parameters,
    ...(ep.request ? { requestBody: { required: true, content: { 'application/json': { schema: ep.request } } } } : {}),
    responses,
  };
}

function buildSpec(svc: ServiceContract) {
  const paths: Record<string, Record<string, unknown>> = {};
  for (const ep of svc.endpoints) (paths[ep.path] ??= {})[ep.method] = operation(ep);
  const used = new Set<string>(['Error']);
  collectRefs(paths, used);
  const components: Record<string, Schema> = {};
  for (const name of [...used].sort()) components[name] = schemas[name]!;
  return {
    openapi: '3.0.3',
    info: { title: svc.title, version: '0.1.0', description: `${svc.description}\n\nGenerated from packages/shared/src/contracts.ts. Do not edit by hand.` },
    servers: [{ url: 'http://localhost:4000', description: 'Local dev API' }],
    security: [{ bearerAuth: [] }],
    paths,
    components: {
      securitySchemes: { bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' } },
      parameters: {
        TenantId: { name: 'X-Tenant-Id', in: 'header', required: true, schema: { type: 'string', format: 'uuid' } },
        InternalToken: { name: 'X-Internal-Token', in: 'header', required: true, schema: { type: 'string' } },
      },
      schemas: components,
    },
  };
}

// Tiny YAML emitter (JSON-compatible subset) so the generator has no dependencies.
function scalar(v: unknown): string {
  if (typeof v === 'string') return /^[A-Za-z_][A-Za-z0-9_ ./-]*$/.test(v) && !/^(true|false|null|yes|no|on|off)$/i.test(v) && !v.endsWith(' ') ? v : JSON.stringify(v);
  return String(v);
}
function toYaml(v: unknown, indent = 0): string {
  const pad = '  '.repeat(indent);
  if (Array.isArray(v)) {
    if (v.length === 0) return '[]';
    return v.map((item) => {
      if (item && typeof item === 'object') {
        const inner = toYaml(item, indent + 1).replace(/^\s+/, '');
        return `${pad}- ${inner}`;
      }
      return `${pad}- ${scalar(item)}`;
    }).join('\n');
  }
  if (v && typeof v === 'object') {
    const entries = Object.entries(v as Record<string, unknown>);
    if (entries.length === 0) return '{}';
    return entries.map(([k, val]) => {
      const key = /^[A-Za-z_][A-Za-z0-9_-]*$/.test(k) ? k : JSON.stringify(k);
      if (val && typeof val === 'object' && (Array.isArray(val) ? val.length : Object.keys(val).length)) {
        return `${pad}${key}:\n${toYaml(val, indent + 1)}`;
      }
      return `${pad}${key}: ${val && typeof val === 'object' ? toYaml(val) : scalar(val)}`;
    }).join('\n');
  }
  return `${pad}${scalar(v)}`;
}

mkdirSync(outDir, { recursive: true });
for (const svc of services) {
  const spec = buildSpec(svc);
  writeFileSync(join(outDir, `${svc.id}.openapi.json`), JSON.stringify(spec, null, 2) + '\n');
  writeFileSync(join(outDir, `${svc.id}.openapi.yaml`), toYaml(spec) + '\n');
  console.log(`openapi/${svc.id}.openapi.{json,yaml}`);
}
