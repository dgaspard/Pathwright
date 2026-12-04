'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { Plan, Program } from '@pathwright/shared';
import { clientApi } from '@/lib/client-api';

export default function NewPlanPage() {
  const router = useRouter();
  const [programs, setPrograms] = useState<Program[]>([]);
  const [programId, setProgramId] = useState('');
  const [goal, setGoal] = useState('');
  const [weeks, setWeeks] = useState(12);
  const [team, setTeam] = useState(6);
  const [stack, setStack] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    clientApi<Program[]>('/programs')
      .then((ps) => { setPrograms(ps); if (ps[0]) setProgramId(ps[0].id); })
      .catch((e: Error) => setError(e.message));
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError(undefined);
    try {
      const res = await clientApi<{ plan: Plan }>('/plans/generate', {
        method: 'POST',
        body: {
          programId, goal, stakeholderNotes: notes || undefined,
          constraints: {
            timelineWeeks: weeks, teamSize: team,
            techStack: stack.split(',').map((s) => s.trim()).filter(Boolean),
          },
        },
      });
      router.push(`/plans/${res.plan.id}`);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <div className="card">
      <h1>Generate a plan</h1>
      <form onSubmit={submit}>
        <label htmlFor="program">Program</label>
        <select id="program" value={programId} onChange={(e) => setProgramId(e.target.value)} required>
          {programs.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <label htmlFor="goal">Goal</label>
        <textarea id="goal" rows={3} value={goal} onChange={(e) => setGoal(e.target.value)} required
          placeholder="e.g. Modernize the benefits enrollment portal" />
        <div className="row">
          <div style={{ flex: 1 }}><label htmlFor="weeks">Timeline (weeks)</label>
            <input id="weeks" type="number" min={1} max={104} value={weeks} onChange={(e) => setWeeks(Number(e.target.value))} /></div>
          <div style={{ flex: 1 }}><label htmlFor="team">Team size</label>
            <input id="team" type="number" min={1} max={500} value={team} onChange={(e) => setTeam(Number(e.target.value))} /></div>
        </div>
        <label htmlFor="stack">Tech stack (comma separated)</label>
        <input id="stack" value={stack} onChange={(e) => setStack(e.target.value)} placeholder="Next.js, DynamoDB" />
        <label htmlFor="notes">Stakeholder notes</label>
        <textarea id="notes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
        <p><button disabled={busy || !programId}>{busy ? 'Generating…' : 'Generate plan'}</button></p>
        {error && <p className="error">{error}</p>}
      </form>
    </div>
  );
}
