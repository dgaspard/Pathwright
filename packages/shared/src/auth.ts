import { createHmac, timingSafeEqual } from 'node:crypto';
import { ApiError } from './errors';
import { emailPk, SK, tenantPk } from './keys';
import type { ApiRequest } from './http';
import type { Store } from './store';
import type { Role } from './types';
import { isUuid } from './validate';

/** What a verified token tells us. In Cognito mode `sub` is the Cognito user id; we map users by email. */
export interface TokenIdentity { sub: string; email: string }
export interface TokenVerifier { verify(token: string): Promise<TokenIdentity> }

const b64url = (buf: Buffer | string) => Buffer.from(buf).toString('base64url');

/**
 * Local dev tokens: HS256 JWTs shaped like Cognito ID tokens (sub, email, token_use, iss, iat, exp).
 * NEVER use in production: AUTH_MODE=cognito swaps in real Cognito verification.
 */
export class LocalTokenService implements TokenVerifier {
  constructor(private readonly secret: string) {}

  private sign(data: string) {
    return createHmac('sha256', this.secret).update(data).digest();
  }

  issue(identity: TokenIdentity, ttlSeconds = 8 * 3600): string {
    const now = Math.floor(Date.now() / 1000);
    const header = b64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
    const payload = b64url(
      JSON.stringify({
        sub: identity.sub, email: identity.email, token_use: 'id', iss: 'pathwright-local', iat: now, exp: now + ttlSeconds,
      }),
    );
    return `${header}.${payload}.${b64url(this.sign(`${header}.${payload}`))}`;
  }

  async verify(token: string): Promise<TokenIdentity> {
    const parts = token.split('.');
    if (parts.length !== 3) throw new ApiError('UNAUTHENTICATED', 'Invalid token');
    const [h, p, s] = parts as [string, string, string];
    const expected = this.sign(`${h}.${p}`);
    const given = Buffer.from(s, 'base64url');
    if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
      throw new ApiError('UNAUTHENTICATED', 'Invalid token signature');
    }
    const claims = JSON.parse(Buffer.from(p, 'base64url').toString('utf8')) as {
      sub: string; email: string; exp: number;
    };
    if (!claims.exp || claims.exp < Math.floor(Date.now() / 1000)) throw new ApiError('UNAUTHENTICATED', 'Token expired');
    return { sub: claims.sub, email: claims.email };
  }
}

/** Verifies Cognito ID tokens (signature, issuer, audience, expiry) via aws-jwt-verify. */
export class CognitoTokenVerifier implements TokenVerifier {
  private verifier?: { verify(t: string): Promise<Record<string, unknown>> };

  constructor(private readonly cfg: { userPoolId?: string; clientId?: string }) {}

  async verify(token: string): Promise<TokenIdentity> {
    if (!this.cfg.userPoolId || !this.cfg.clientId) {
      throw new ApiError('INTERNAL_ERROR', 'COGNITO_USER_POOL_ID and COGNITO_CLIENT_ID must be set when AUTH_MODE=cognito');
    }
    if (!this.verifier) {
      const { CognitoJwtVerifier } = await import('aws-jwt-verify');
      this.verifier = CognitoJwtVerifier.create({
        userPoolId: this.cfg.userPoolId, tokenUse: 'id', clientId: this.cfg.clientId,
      }) as unknown as typeof this.verifier;
    }
    try {
      const payload = await this.verifier!.verify(token);
      return { sub: String(payload.sub), email: String(payload.email ?? '') };
    } catch {
      throw new ApiError('UNAUTHENTICATED', 'Invalid or expired token');
    }
  }
}

export interface AuthDeps { store: Store; tokens: TokenVerifier }

export interface RequestContext { userId: string; email: string; tenantId: string; role: Role }

/**
 * Authenticate the bearer token, validate X-Tenant-Id, and check the caller's membership + role.
 * The tenant ALWAYS comes from here, never from the request body.
 */
export async function requireContext(req: ApiRequest, deps: AuthDeps, allowed?: readonly Role[]): Promise<RequestContext> {
  const m = /^Bearer\s+(.+)$/i.exec(req.headers['authorization'] ?? '');
  if (!m) throw new ApiError('UNAUTHENTICATED', 'Missing bearer token');
  const identity = await deps.tokens.verify(m[1]!);

  const tenantId = req.headers['x-tenant-id'];
  if (!tenantId || !isUuid(tenantId)) throw new ApiError('VALIDATION_ERROR', 'X-Tenant-Id header must be a UUID', { field: 'X-Tenant-Id' });

  const ref = await deps.store.get<{ pk: string; sk: string; userId: string }>(emailPk(identity.email), 'USER');
  if (!ref) throw new ApiError('UNAUTHENTICATED', 'Unknown user');
  const membership = await deps.store.get<{ pk: string; sk: string; role: Role }>(tenantPk(tenantId), SK.member(ref.userId));
  if (!membership) throw new ApiError('FORBIDDEN', 'You are not a member of this tenant');
  if (allowed && !allowed.includes(membership.role)) {
    throw new ApiError('FORBIDDEN', `Role '${membership.role}' cannot perform this action`, { requiredRoles: [...allowed] });
  }
  return { userId: ref.userId, email: identity.email, tenantId, role: membership.role };
}

export function requireInternal(req: ApiRequest, expectedToken: string): void {
  if (req.headers['x-internal-token'] !== expectedToken) {
    throw new ApiError('FORBIDDEN', 'Internal endpoint');
  }
}
