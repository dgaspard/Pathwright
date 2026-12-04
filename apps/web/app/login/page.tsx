'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import type { Membership, User } from '@pathwright/shared';
import { clientApi, setSession } from '@/lib/client-api';

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('pm@pathwright.dev');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  async function requestLink(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError(undefined);
    try {
      const res = await clientApi<{ sent: boolean; devCode?: string }>('/auth/magic-link', { method: 'POST', body: { email } });
      setSent(res.sent);
      if (res.devCode) setCode(res.devCode); // local mode only: saves a trip to the API log
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function verify(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError(undefined);
    try {
      const res = await clientApi<{ token: string; user: User; memberships: Membership[] }>('/auth/verify', {
        method: 'POST', body: { email, code },
      });
      const tenant = res.memberships[0]?.tenantId;
      if (!tenant) throw new Error('This account does not belong to a tenant yet.');
      setSession(res.token, tenant);
      router.push('/plans');
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card" style={{ maxWidth: 420 }}>
      <h1>Sign in</h1>
      <form onSubmit={sent ? verify : requestLink}>
        <label htmlFor="email">Email</label>
        <input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required disabled={sent} />
        {sent && (
          <>
            <label htmlFor="code">Code from your email</label>
            <input id="code" value={code} onChange={(e) => setCode(e.target.value)} required inputMode="numeric" />
            <p className="muted">Local mode: the code is pre-filled and also printed in the API log.</p>
          </>
        )}
        <p><button disabled={busy}>{sent ? 'Verify and sign in' : 'Email me a sign-in code'}</button></p>
        {error && <p className="error">{error}</p>}
      </form>
    </div>
  );
}
