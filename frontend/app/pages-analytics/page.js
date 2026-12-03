'use client';

import { FileText, Download } from 'lucide-react';
import { useProject } from '@/components/providers/ProjectProvider';
import { usePages } from '@/hooks/usePages';
import { Card } from '@/components/ui/Card';
import { QueryError } from '@/components/ui/QueryError';
import { Skeleton } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/EmptyState';
import { formatDuration, formatNumber } from '@/lib/utils';
import { ExportButton } from '@/components/dashboard/ExportButton';
export default function PageAnalyticsPage() {
  const {
    projectId,
    days
  } = useProject();
  const {
    data: pages,
    isLoading, isError, refetch
  } = usePages(projectId, days);
  return <div className="space-y-4">
      <div className="flex justify-end">
        <ExportButton projectId={projectId} type="events" format="csv">
            <Download size={14} /> Export raw events
          </ExportButton>
      </div>

      <Card className="overflow-hidden">
        {isError ? <QueryError title="Could not load page analytics" retry={refetch} /> : isLoading ? <div className="space-y-2 p-5">
            {Array.from({
          length: 6
        }).map((_, i) => <Skeleton key={i} className="h-10" />)}
          </div> : !pages || pages.length === 0 ? <EmptyState icon={FileText} title="No page data yet" description="Page-level stats appear once visitors start browsing." /> : <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-border text-xs text-muted">
                  <th className="px-5 py-3 font-normal">Page</th>
                  <th className="px-5 py-3 font-normal">Views</th>
                  <th className="px-5 py-3 font-normal">Unique visitors</th>
                  <th className="px-5 py-3 font-normal">Clicks</th>
                  <th className="px-5 py-3 font-normal">Avg. time on page</th>
                </tr>
              </thead>
              <tbody>
                {pages.map(p => <tr key={p.pageUrl} className="border-b border-border/60 last:border-0 hover:bg-elevated">
                    <td className="px-5 py-3 font-mono text-xs text-ink">{p.pageUrl}</td>
                    <td className="px-5 py-3 font-mono text-xs tabular-nums text-ink">{formatNumber(p.views)}</td>
                    <td className="px-5 py-3 font-mono text-xs tabular-nums text-ink">{formatNumber(p.uniqueVisitors)}</td>
                    <td className="px-5 py-3 font-mono text-xs tabular-nums text-ink">{formatNumber(p.clicks)}</td>
                    <td className="px-5 py-3 font-mono text-xs tabular-nums text-muted">
                      {formatDuration(p.avgTimeOnPageSeconds)}
                    </td>
                  </tr>)}
              </tbody>
            </table>
          </div>}
      </Card>
    </div>;
}