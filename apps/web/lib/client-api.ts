'use client';
import type { ErrorBody } from '@pathwright/shared';

const BASE = `${process.env.NEXT_PUBLIC_API_URL ?? ''}/api`;

function cookie(name: string): string | undefined {
  return document.cookie.split('; ').find((c) => c.startsWith(`${name}=`))?.split('=')[1];
}

export function setSession(token: string, tenantId: string) {
  const attrs = 'path=/; max-age=28800; samesite=lax';
  document.cookie = `pw_token=${token}; ${attrs}`;
  document.cookie = `pw_tenant=${tenantId}; ${attrs}`;
}

export function clearSession() {
  document.cookie = 'pw_token=; path=/; max-age=0';
  document.cookie = 'pw_tenant=; path=/; max-age=0';
}

export async function clientApi<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const token = cookie('pw_token');
  const tenant = cookie('pw_tenant');
  const res = await fetch(`${BASE}${path}`, {
    method: init.method ?? 'GET',
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...(tenant ? { 'x-tenant-id': tenant } : {}),
    },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });
  const data = await res.json();
  if (!res.ok) throw new Error((data as ErrorBody).message ?? 'Request failed');
  return data as T;
}
