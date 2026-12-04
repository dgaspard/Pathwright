import { randomInt, randomUUID } from 'node:crypto';
import {
  ApiError, asObject, emailPk, magicPk, ok, pathUuid, reqEmail, reqString, requireContext, SK, tenantPk, toEntity,
  userPk, type Config, type LocalTokenService, type Membership, type Role, type Route, type ServiceDeps, type Tenant, type User,
} from '@pathwright/shared';
import { CognitoMagicLink } from './cognito';

export interface IdentityDeps extends ServiceDeps {
  config: Config;
  /** Present in AUTH_MODE=local; used to mint dev tokens. */
  localTokens?: LocalTokenService;
}

export interface ProvisionInput {
  tenantId?: string;
  tenantName: string;
  members: { email: string; name: string; role: Role }[];
}

const CODE_TTL_MS = 10 * 60 * 1000;

export function createIdentityService(deps: IdentityDeps) {
  const { store, config, logger } = deps;
  const cognito = config.authMode === 'cognito' ? new CognitoMagicLink(config, store) : undefined;

  async function findUserByEmail(email: string): Promise<User | undefined> {
    const ref = await store.get<{ pk: string; sk: string; userId: string }>(emailPk(email), 'USER');
    if (!ref) return undefined;
    const item = await store.get(userPk(ref.userId), 'PROFILE');
    return item ? toEntity<User>(item) : undefined;
  }

  async function membershipsOf(userId: string): Promise<Membership[]> {
    const items = await store.query(userPk(userId), 'MEMBERSHIP#');
    return items.map((i) => toEntity<Membership>(i));
  }

  /**
   * Create a tenant and its members (idempotent per email). Used by the seed script and BDD steps.
   * (Self-service tenant signup is out of scope for the base project.)
   */
  async function provisionTenant(input: ProvisionInput): Promise<{ tenant: Tenant; users: (User & { role: Role })[] }> {
    const existing = input.tenantId ? await store.get(tenantPk(input.tenantId), SK.tenant) : undefined;
    const tenant: Tenant = existing
      ? toEntity<Tenant>(existing)
      : { id: input.tenantId ?? randomUUID(), name: input.tenantName, createdAt: new Date().toISOString() };
    if (!existing) await store.put({ pk: tenantPk(tenant.id), sk: SK.tenant, ...tenant }, { ifNotExists: true });
    const users: (User & { role: Role })[] = [];
    for (const m of input.members) {
      const email = m.email.toLowerCase();
      let user = await findUserByEmail(email);
      if (!user) {
        user = { id: randomUUID(), email, name: m.name };
        await store.put({ pk: userPk(user.id), sk: 'PROFILE', ...user });
        await store.put({ pk: emailPk(email), sk: 'USER', userId: user.id });
      }
      const membership: Membership = { userId: user.id, tenantId: tenant.id, role: m.role };
      await store.put({ pk: tenantPk(tenant.id), sk: SK.member(user.id), ...membership });
      await store.put({ pk: userPk(user.id), sk: `MEMBERSHIP#${tenant.id}`, ...membership });
      users.push({ ...user, role: m.role });
    }
    return { tenant, users };
  }

  const devMode = config.authMode === 'local' && config.nodeEnv !== 'production';

  const routes: Route[] = [
    {
      method: 'POST', path: '/auth/magic-link',
      handler: async (req) => {
        const email = reqEmail(asObject(req.body));
        if (cognito) {
          await cognito.start(email);
          return ok({ sent: true });
        }
        // Local mode: never reveal whether the email exists.
        const user = await findUserByEmail(email);
        let devCode: string | undefined;
        if (user) {
          const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
          await store.put({ pk: magicPk(email), sk: 'CODE', code, expiresAt: Date.now() + CODE_TTL_MS });
          logger.info('auth.magic_link', {
            email, link: `${config.webBaseUrl}/login?email=${encodeURIComponent(email)}&code=${code}`,
          });
          if (devMode) devCode = code;
        }
        return ok({ sent: true, ...(devCode ? { devCode } : {}) });
      },
    },
    {
      method: 'POST', path: '/auth/verify',
      handler: async (req) => {
        const body = asObject(req.body);
        const email = reqEmail(body);
        const code = reqString(body, 'code', 64);
        let token: string;
        if (cognito) {
          token = await cognito.finish(email, code);
        } else {
          const rec = await store.get<{ pk: string; sk: string; code: string; expiresAt: number }>(magicPk(email), 'CODE');
          if (!rec || rec.code !== code || rec.expiresAt < Date.now()) {
            throw new ApiError('UNAUTHENTICATED', 'Invalid or expired code');
          }
          await store.delete(magicPk(email), 'CODE'); // single use
          if (!deps.localTokens) throw new ApiError('INTERNAL_ERROR', 'Local token service not configured');
          const u = await findUserByEmail(email);
          if (!u) throw new ApiError('UNAUTHENTICATED', 'Invalid or expired code');
          token = deps.localTokens.issue({ sub: u.id, email });
        }
        const user = await findUserByEmail(email);
        if (!user) throw new ApiError('UNAUTHENTICATED', 'No Pathwright account for this email');
        return ok({ token, user, memberships: await membershipsOf(user.id) });
      },
    },
    {
      method: 'GET', path: '/tenants/:tenantId',
      handler: async (req) => {
        const tenantId = pathUuid(req.params, 'tenantId');
        const ctx = await requireContext(req, deps);
        if (ctx.tenantId !== tenantId) throw new ApiError('FORBIDDEN', 'X-Tenant-Id does not match the requested tenant');
        const item = await store.get(tenantPk(tenantId), SK.tenant);
        if (!item) throw new ApiError('NOT_FOUND', 'Tenant not found');
        return ok(toEntity<Tenant>(item));
      },
    },
    {
      method: 'GET', path: '/tenants/:tenantId/members',
      handler: async (req) => {
        const tenantId = pathUuid(req.params, 'tenantId');
        const ctx = await requireContext(req, deps);
        if (ctx.tenantId !== tenantId) throw new ApiError('FORBIDDEN', 'X-Tenant-Id does not match the requested tenant');
        const members = await store.query<{ pk: string; sk: string; userId: string; role: Role }>(tenantPk(tenantId), SK.memberPrefix);
        const out = [];
        for (const m of members) {
          const u = await store.get(userPk(m.userId), 'PROFILE');
          if (u) out.push({ user: toEntity<User>(u), role: m.role });
        }
        return ok(out);
      },
    },
  ];

  return { routes, provisionTenant, findUserByEmail };
}
