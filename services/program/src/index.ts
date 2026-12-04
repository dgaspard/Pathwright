import { randomUUID } from 'node:crypto';
import {
  ApiError, asObject, created, ok, optEnum, optString, pathUuid, PROGRAM_STATUSES, reqString, requireContext, SK, tenantPk,
  toEntity, type Program, type Route, type ServiceDeps,
} from '@pathwright/shared';

export function createProgramService(deps: ServiceDeps) {
  const { store } = deps;

  const routes: Route[] = [
    {
      method: 'POST', path: '/programs',
      handler: async (req) => {
        const ctx = await requireContext(req, deps, ['admin', 'pm']);
        const body = asObject(req.body);
        const now = new Date().toISOString();
        const program: Program = {
          id: randomUUID(), tenantId: ctx.tenantId, name: reqString(body, 'name', 200),
          description: optString(body, 'description') ?? '', status: 'active', createdAt: now, updatedAt: now,
        };
        await store.put({ pk: tenantPk(ctx.tenantId), sk: SK.program(program.id), ...program });
        return created(program);
      },
    },
    {
      method: 'GET', path: '/programs',
      handler: async (req) => {
        const ctx = await requireContext(req, deps);
        const items = await store.query(tenantPk(ctx.tenantId), SK.programPrefix);
        return ok(items.map((i) => toEntity<Program>(i)).sort((a, b) => a.createdAt.localeCompare(b.createdAt)));
      },
    },
    {
      method: 'GET', path: '/programs/:programId',
      handler: async (req) => {
        const ctx = await requireContext(req, deps);
        const item = await store.get(tenantPk(ctx.tenantId), SK.program(pathUuid(req.params, 'programId')));
        if (!item) throw new ApiError('NOT_FOUND', 'Program not found');
        return ok(toEntity<Program>(item));
      },
    },
    {
      method: 'PATCH', path: '/programs/:programId',
      handler: async (req) => {
        const ctx = await requireContext(req, deps, ['admin', 'pm']);
        const sk = SK.program(pathUuid(req.params, 'programId'));
        const item = await store.get(tenantPk(ctx.tenantId), sk);
        if (!item) throw new ApiError('NOT_FOUND', 'Program not found');
        const body = asObject(req.body);
        const updated = {
          ...item,
          ...(optString(body, 'name', 200) !== undefined ? { name: optString(body, 'name', 200) } : {}),
          ...(optString(body, 'description') !== undefined ? { description: optString(body, 'description') } : {}),
          ...(optEnum(body, 'status', PROGRAM_STATUSES) ? { status: optEnum(body, 'status', PROGRAM_STATUSES) } : {}),
          updatedAt: new Date().toISOString(),
        };
        await store.put(updated);
        return ok(toEntity<Program>(updated));
      },
    },
  ];

  return { routes };
}
