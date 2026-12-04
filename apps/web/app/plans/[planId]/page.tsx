import type { Dependency, Milestone, Phase, Plan, Risk, WorkItem } from '@pathwright/shared';
import { serverApi } from '@/lib/api';

export const dynamic = 'force-dynamic';

interface Detail { plan: Plan; phases: Phase[]; milestones: Milestone[]; dependencies: Dependency[] }

export default async function PlanPage({ params }: { params: Promise<{ planId: string }> }) {
  const { planId } = await params;
  const [detail, workItems, risks] = await Promise.all([
    serverApi<Detail>(`/plans/${planId}`),
    serverApi<WorkItem[]>(`/plans/${planId}/work-items`),
    serverApi<Risk[]>(`/plans/${planId}/risks`),
  ]);
  const { plan, phases, milestones } = detail;

  return (
    <>
      <h1>{plan.name}</h1>
      <p className="muted">{plan.goal} · {plan.startDate} → {plan.targetEndDate} · <span className="pill">{plan.status}</span></p>

      <h2>Phases &amp; milestones</h2>
      {phases.map((ph) => (
        <div className="card" key={ph.id}>
          <div className="row"><strong>{ph.order}. {ph.name}</strong><span className="muted">{ph.startDate} → {ph.endDate}</span></div>
          <div className="muted">
            {milestones.filter((m) => m.phaseId === ph.id).map((m) => `◆ ${m.name} (${m.dueDate})`).join(' · ')}
          </div>
          <ul>
            {workItems.filter((w) => w.phaseId === ph.id).map((w) => (
              <li key={w.id}>{w.title} <span className="pill">{w.type}</span> <span className={`pill ${w.priority}`}>{w.priority}</span></li>
            ))}
          </ul>
        </div>
      ))}

      <h2>Risks</h2>
      <div className="card">
        {risks.length === 0 ? <span className="muted">No risks recorded.</span> : (
          <table>
            <thead><tr><th>Risk</th><th>Severity</th><th>Status</th></tr></thead>
            <tbody>{risks.map((r) => (
              <tr key={r.id}><td><strong>{r.title}</strong><div className="muted">{r.description}</div></td>
                <td><span className={`pill ${r.severity}`}>{r.severity}</span></td><td>{r.status}</td></tr>
            ))}</tbody>
          </table>
        )}
      </div>
    </>
  );
}
