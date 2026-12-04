import { ApiError } from './errors';

export type Obj = Record<string, unknown>;

const fail = (field: string, msg: string) =>
  new ApiError('VALIDATION_ERROR', `${field}: ${msg}`, { field });

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const isUuid = (v: unknown): v is string => typeof v === 'string' && UUID_RE.test(v);

export function asObject(body: unknown, label = 'body'): Obj {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    throw new ApiError('VALIDATION_ERROR', `${label} must be a JSON object`);
  }
  return body as Obj;
}

export function optString(o: Obj, key: string, max = 4000): string | undefined {
  const v = o[key];
  if (v === undefined || v === null) return undefined;
  if (typeof v !== 'string') throw fail(key, 'must be a string');
  const t = v.trim();
  if (t.length > max) throw fail(key, `must be at most ${max} characters`);
  return t;
}

export function reqString(o: Obj, key: string, max = 4000): string {
  const v = optString(o, key, max);
  if (!v) throw fail(key, 'is required');
  return v;
}

export function optEnum<T extends string>(o: Obj, key: string, values: readonly T[]): T | undefined {
  const v = o[key];
  if (v === undefined || v === null) return undefined;
  if (typeof v !== 'string' || !(values as readonly string[]).includes(v)) {
    throw fail(key, `must be one of: ${values.join(', ')}`);
  }
  return v as T;
}

export function reqEnum<T extends string>(o: Obj, key: string, values: readonly T[]): T {
  const v = optEnum(o, key, values);
  if (v === undefined) throw fail(key, 'is required');
  return v;
}

export function optInt(o: Obj, key: string, min: number, max: number): number | undefined {
  const v = o[key];
  if (v === undefined || v === null) return undefined;
  if (typeof v !== 'number' || !Number.isInteger(v) || v < min || v > max) {
    throw fail(key, `must be an integer between ${min} and ${max}`);
  }
  return v;
}

export function optDate(o: Obj, key: string): string | undefined {
  const v = o[key];
  if (v === undefined || v === null) return undefined;
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) throw fail(key, 'must be a date (YYYY-MM-DD)');
  const d = new Date(`${v}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== v) throw fail(key, 'is not a valid date');
  return v;
}

export function reqDate(o: Obj, key: string): string {
  const v = optDate(o, key);
  if (!v) throw fail(key, 'is required');
  return v;
}

export function optUuid(o: Obj, key: string): string | undefined {
  const v = o[key];
  if (v === undefined || v === null) return undefined;
  if (!isUuid(v)) throw fail(key, 'must be a UUID');
  return v;
}

export function reqUuid(o: Obj, key: string): string {
  const v = optUuid(o, key);
  if (!v) throw fail(key, 'is required');
  return v;
}

export function reqEmail(o: Obj, key = 'email'): string {
  const v = reqString(o, key, 320).toLowerCase();
  if (!EMAIL_RE.test(v)) throw fail(key, 'must be a valid email address');
  return v;
}

export function pathUuid(params: Record<string, string>, key: string): string {
  const v = params[key];
  if (!isUuid(v)) throw new ApiError('VALIDATION_ERROR', `${key} must be a UUID`, { field: key });
  return v;
}
