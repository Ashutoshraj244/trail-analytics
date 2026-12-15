'use client';

import { useEffect, useState } from 'react';
import { Search, Users as UsersIcon, Download } from 'lucide-react';
import { useProject } from '@/components/providers/ProjectProvider';
import { useUsers } from '@/hooks/useUsers';
import { useRetention } from '@/hooks/useRetention';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { QueryError } from '@/components/ui/QueryError';
import { Skeleton } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/EmptyState';
import { Pagination } from '@/components/ui/Pagination';
import { Badge } from '@/components/ui/Badge';
import { DeviceBadge } from '@/components/dashboard/DeviceBadge';
import { formatDateTime } from '@/lib/utils';
import { ExportButton } from '@/components/dashboard/ExportButton';
function RetentionStrip() {
  const {
    projectId
  } = useProject();
  const {
    data: retention,
    isLoading, isError, refetch
  } = useRetention(projectId);
  if (isLoading) return <Skeleton className="h-20" />;
  if (isError) return <Card><QueryError title="Could not load retention" retry={refetch} /></Card>;
  if (!retention) return null;
  return <Card className="grid grid-cols-3 divide-x divide-border p-0">
      {retention.map(m => <div key={m.day} className="p-4">
          <p className="text-xs text-muted">Day {m.day} retention</p>
          <p className="mt-1 font-mono text-xl tabular-nums text-ink">
            {m.retentionRate}
            <span className="text-sm text-faint">%</span>
          </p>
          <p className="mt-0.5 text-[11px] text-faint">
            {m.retainedUsers} of {m.eligibleUsers} eligible users came back
          </p>
        </div>)}
    </Card>;
}
export default function UsersPage() {
  const {
    projectId
  } = useProject();
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  useEffect(() => {
    const t = setTimeout(() => {
      setSearch(searchInput);
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [searchInput]);
  useEffect(() => setPage(1), [projectId]);
  const {
    data,
    isLoading, isError, refetch
  } = useUsers(projectId, page, 20, search);
  return <div className="space-y-4">
      <RetentionStrip />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:w-72">
          <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-faint" />
          <Input value={searchInput} onChange={e => setSearchInput(e.target.value)} placeholder="Search by user ID..." className="pl-8" />
        </div>
        <ExportButton projectId={projectId} type="sessions" format="json">
            <Download size={14} /> Export sessions
          </ExportButton>
      </div>

      <Card className="overflow-hidden">
        {isError ? <QueryError title="Could not load visitors" retry={refetch} /> : isLoading ? <div className="space-y-2 p-5">
            {Array.from({
          length: 8
        }).map((_, i) => <Skeleton key={i} className="h-10" />)}
          </div> : !data || data.items.length === 0 ? <EmptyState icon={UsersIcon} title="No visitors yet" description="Anonymous visitor profiles build up automatically as the tracker sees new userIds." /> : <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-border text-xs text-muted">
                    <th className="px-5 py-3 font-normal">User</th>
                    <th className="px-5 py-3 font-normal">Device</th>
                    <th className="px-5 py-3 font-normal">Browser / OS</th>
                    <th className="px-5 py-3 font-normal">Sessions</th>
                    <th className="px-5 py-3 font-normal">First seen</th>
                    <th className="px-5 py-3 font-normal">Last seen</th>
                    <th className="px-5 py-3 font-normal">Type</th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map(u => <tr key={u.userId} className="border-b border-border/60 last:border-0 hover:bg-elevated">
                      <td className="px-5 py-3 font-mono text-xs text-ink">{u.userId.slice(0, 8)}…</td>
                      <td className="px-5 py-3">
                        <DeviceBadge device={u.device} />
                      </td>
                      <td className="px-5 py-3 text-xs text-muted">
                        {u.browser || '—'} {u.os ? `· ${u.os}` : ''}
                      </td>
                      <td className="px-5 py-3 font-mono text-xs tabular-nums text-ink">{u.totalSessions}</td>
                      <td className="px-5 py-3 text-xs text-muted">{formatDateTime(u.firstSeen)}</td>
                      <td className="px-5 py-3 text-xs text-muted">{formatDateTime(u.lastSeen)}</td>
                      <td className="px-5 py-3">
                        <Badge tone={u.isReturning ? 'amber' : 'neutral'}>
                          {u.isReturning ? 'returning' : 'new'}
                        </Badge>
                      </td>
                    </tr>)}
                </tbody>
              </table>
            </div>
            <Pagination page={data.page} totalPages={data.totalPages} total={data.total} onChange={setPage} />
          </>}
      </Card>
    </div>;
}