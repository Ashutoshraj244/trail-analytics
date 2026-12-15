'use client';

import { useState } from 'react';
import { Sparkles, Activity, Search, AlertCircle, Clock } from 'lucide-react';
import { useProject } from '@/components/providers/ProjectProvider';
import { useInsights, useAnalyze, useInsightJob, jobActive } from '@/hooks/useInsights';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Skeleton } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/EmptyState';
import { formatDateTime } from '@/lib/utils';
export default function InsightsPage() {
  const {
    projectId
  } = useProject();
  const {
    data: insights,
    isLoading,
    isError,
    refetch
  } = useInsights(projectId);
  const analyzeMutation = useAnalyze(projectId);
  const job = useInsightJob(projectId);
  const active = jobActive(job.data);
  const busy = analyzeMutation.isPending || active;
  const [errorMsg, setErrorMsg] = useState('');
  const handleRunAnalysis = () => {
    setErrorMsg('');
    analyzeMutation.mutate(undefined, {
      onError: err => {
        if (err.response?.status === 429) {
          const seconds = Number(err.response?.headers?.['retry-after']);
          setErrorMsg(seconds > 0 ? `Try again in ${Math.ceil(seconds / 60)} min.` : 'Analysis cooldown is active.');
        } else {
          setErrorMsg(err.response?.data?.message ?? 'An error occurred during analysis.');
        }
      }
    });
  };
  return <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-semibold text-ink">Agentic Insights</h2>
          <p className="text-sm text-faint">Autonomous AI analysis of your analytics data</p>
        </div>
        <div className="flex items-center gap-3">
          {errorMsg && <div className="flex items-center gap-1.5 text-xs text-rose-500 font-medium bg-rose-500/10 px-3 py-1.5 rounded-md">
              <AlertCircle size={14} />
              {errorMsg}
            </div>}
          <Button onClick={handleRunAnalysis} disabled={busy || !projectId} className="bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm flex items-center gap-2">
            {busy ? <Clock size={16} className="animate-spin" /> : <Sparkles size={16} />}
            {busy ? (job.data?.status === 'running' ? 'Analyzing…' : 'Queued…') : 'Run Analysis'}
          </Button>
        </div>
      </div>

      {job.data?.status === 'failed' && <p role="alert" className="text-sm text-rose">{job.data.error}</p>}
      {job.isError && <Button onClick={() => job.refetch()}>Retry loading analysis status</Button>}
      {isLoading ? <div className="space-y-4">
          <Skeleton className="h-48 w-full" />
          <Skeleton className="h-48 w-full" />
        </div> : isError ? <EmptyState icon={AlertCircle} title="Could not load insights" description="Try loading insight history again." action={<Button onClick={() => refetch()}>Retry</Button>} /> : !insights || insights.length === 0 ? <EmptyState icon={Activity} title="No insights yet" description="Run an analysis to have the AI agent examine your funnel, retention, and page stats." /> : <div className="grid gap-4">
          {insights.map(insight => <Card key={insight._id} className="p-6">
              <div className="flex justify-between items-start mb-4">
                <h3 className="font-semibold text-lg text-ink">
                  {insight.finding}
                </h3>
                <span className="text-xs text-muted whitespace-nowrap ml-4">
                  {formatDateTime(insight.createdAt)}
                </span>
              </div>
              
              <div className="space-y-4 text-sm text-muted">
                <div>
                  <strong className="text-ink">Evidence:</strong>
                  <p className="mt-1">{insight.evidence}</p>
                </div>
                
                <div>
                  <strong className="text-ink">Suggested Action:</strong>
                  <p className="mt-1">{insight.suggestedAction}</p>
                </div>

                <div className="pt-4 mt-4 border-t border-border/50">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-medium text-faint flex items-center gap-1.5">
                      <Search size={12} />
                      Tools Used:
                    </span>
                    {insight.toolsUsed && insight.toolsUsed.length > 0 ? insight.toolsUsed.map(tool => <span key={tool} className="px-2 py-1 bg-surface text-ink text-[11px] font-mono rounded-md border border-border">
                          {tool}()
                        </span>) : <span className="text-xs text-faint italic">None</span>}
                  </div>
                </div>
              </div>
            </Card>)}
        </div>}
    </div>;
}