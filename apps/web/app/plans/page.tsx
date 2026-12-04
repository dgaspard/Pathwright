import Link from 'next/link';
import type { Plan } from '@pathwright/shared';
import { serverApi } from '@/lib/api';

export const dynamic = 'force-dynamic';

export default async function PlansPage() {
  const plans = await serverApi<Plan[]>('/plans');
  return (
    <>
      <div className="row">
        <h1>Plans</h1>
        <Link className="btn" href="/plans/new">Generate a plan</Link>
      </div>
      {plans.length === 0 && <p className="muted">No plans yet. Generate one from a goal.</p>}
      {plans.map((p) => (
        <div className="card" key={p.id}>
          <div className="row">
            <Link href={`/plans/${p.id}`}><strong>{p.name}</strong></Link>
            <span className="pill">{p.status}</span>
          </div>
          <div className="muted">{p.goal}</div>
          {p.startDate && <div className="muted">{p.startDate} → {p.targetEndDate}</div>}
        </div>
      ))}
    </>
  );
}
