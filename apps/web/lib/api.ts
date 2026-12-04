import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import type { ErrorBody } from '@pathwright/shared';

const API = process.env.API_INTERNAL_URL || 'http://localhost:4000';

export class ApiFailure extends Error {
  constructor(public status: number, public body: ErrorBody) {
    super(body.message);
  }
}

/** Server-side API call (React Server Components). Redirects to /login when the session is missing/expired. */
export async function serverApi<T>(path: string): Promise<T> {
  const jar = await cookies();
  const token = jar.get('pw_token')?.value;
  const tenant = jar.get('pw_tenant')?.value;
  if (!token || !tenant) redirect('/login');
  let res: Response;
  try {
    res = await fetch(`${API}${path}`, {
      headers: { authorization: `Bearer ${token}`, 'x-tenant-id': tenant },
      cache: 'no-store',
    });
  } catch {
    throw new Error(`Cannot reach the Pathwright API at ${API}. Is "npm run dev:api" running?`);
  }
  if (res.status === 401 || res.status === 403) redirect('/login');
  const body = await res.json();
  if (!res.ok) throw new ApiFailure(res.status, body as ErrorBody);
  return body as T;
}
