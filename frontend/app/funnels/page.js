'use client';

import { useState } from 'react';
import { Plus, X, GitBranch, ArrowDown } from 'lucide-react';
import { useProject } from '@/components/providers/ProjectProvider';
import { useFunnel } from '@/hooks/useFunnel';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { QueryError } from '@/components/ui/QueryError';
import { Skeleton } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/EmptyState';
import { formatNumber } from '@/lib/utils';
const MAX_STEPS = 20;
const DEFAULT_STEPS = ['/', '/pricing', '/checkout'];
export default function FunnelsPage() {
  const {
    projectId,
    days
  } = useProject();
  const [draftSteps, setDraftSteps] = useState(DEFAULT_STEPS);
  const [submittedSteps, setSubmittedSteps] = useState(DEFAULT_STEPS);
  const {
    data: funnel,
    isLoading, isError, refetch,
    isFetched
  } = useFunnel(projectId, submittedSteps, days);
  const updateStep = (i, value) => {
    setDraftSteps(prev => prev.map((s, idx) => idx === i ? value : s));
  };
  const addStep = () => setDraftSteps(prev => [...prev, '']);
  const removeStep = i => setDraftSteps(prev => prev.filter((_, idx) => idx !== i));
  const canRun = draftSteps.filter(s => s.trim()).length >= 2;
  const maxSessions = funnel && funnel.length > 0 ? funnel[0].sessions : 0;
  return <div className="space-y-4">
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Build a funnel</CardTitle>
            <CardDescription>
              Enter page URLs in the order a visitor should hit them — exactly as they're tracked (e.g. <code>/pricing</code>).
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent className="space-y-3 pt-3">
          {draftSteps.map((step, i) => <div key={i} className="flex items-center gap-2">
              <span className="w-5 text-center font-mono text-xs text-faint">{i + 1}</span>
              <Input value={step} onChange={e => updateStep(i, e.target.value)} placeholder={i === 0 ? '/landing' : '/next-step'} />
              {draftSteps.length > 2 && <Button variant="ghost" size="icon" onClick={() => removeStep(i)}>
                  <X size={14} />
                </Button>}
            </div>)}
          <div className="flex items-center gap-2 pt-1">
            <Button variant="ghost" size="sm" onClick={addStep} disabled={draftSteps.length >= MAX_STEPS}>
              <Plus size={14} /> Add step
            </Button>
            <Button variant="primary" size="sm" disabled={!canRun} onClick={() => setSubmittedSteps(draftSteps.filter(s => s.trim()))}>
              Analyze funnel
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Drop-off</CardTitle>
            <CardDescription>Sessions that reached each step, over the last {days} days</CardDescription>
          </div>
        </CardHeader>
        <CardContent className="pt-3">
          {isError ? <QueryError title="Could not load funnel" retry={refetch} /> : isLoading ? <Skeleton className="h-64" /> : !isFetched || !funnel || funnel.length === 0 ? <EmptyState icon={GitBranch} title="No funnel run yet" description="Add at least two steps and hit Analyze." /> : maxSessions === 0 ? <EmptyState icon={GitBranch} title="No sessions matched the first step" description="Double check the page URL matches exactly what the tracker records (check the Pages tab for exact paths)." /> : <div className="space-y-1">
              {funnel.map((step, i) => <div key={`${i}:${step.step}`}>
                  <div className="flex items-center gap-4">
                    <div className="flex-1">
                      <div className="mb-1.5 flex items-baseline justify-between text-xs">
                        <span className="font-mono text-ink">{step.step}</span>
                        <span className="text-muted">
                          <span className="font-mono tabular-nums text-ink">{formatNumber(step.sessions)}</span> sessions ·{' '}
                          <span className="tabular-nums">{step.conversionFromStart}%</span>
                        </span>
                      </div>
                      <div className="h-8 w-full overflow-hidden rounded-md bg-elevated">
                        <div className="h-full rounded-md bg-amber/80 transition-all" style={{
                    width: `${Math.max(2, step.conversionFromStart)}%`
                  }} />
                      </div>
                    </div>
                  </div>
                  {i < funnel.length - 1 && <div className="flex items-center gap-2 py-2 pl-1 text-[11px] text-rose">
                      <ArrowDown size={12} />
                      {funnel[i + 1].dropOffFromPrevious}% drop-off to next step
                    </div>}
                </div>)}
            </div>}
        </CardContent>
      </Card>
    </div>;
}