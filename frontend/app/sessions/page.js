'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Search, ListTree, Download } from 'lucide-react';
import { useProject } from '@/components/providers/ProjectProvider';
import { useSessions } from '@/hooks/useSessions';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { QueryError } from '@/components/ui/QueryError';
import { Skeleton } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/EmptyState';
import { Pagination } from '@/components/ui/Pagination';
import { DeviceBadge } from '@/components/dashboard/DeviceBadge';
import { Badge } from '@/components/ui/Badge';
import { formatDateTime, formatDuration, truncateUrl } from '@/lib/utils';
import { ExportButton } from '@/components/dashboard/ExportButton';
const SORTS = [{
  value: '-startTime',
  label: 'Most recent'
}, {
  value: 'startTime',
  label: 'Oldest first'
}, {
  value: '-duration',
  label: 'Longest duration'
}, {
  value: '-eventsCount',
  label: 'Most events'
}];
const DEVICES = ['desktop', 'mobile', 'tablet'];
const BROWSERS = ['Chrome', 'Firefox', 'Safari', 'Edge', 'Opera', 'Other'];
export default function SessionsPage() {
  const router = useRouter();
  const {
    projectId
  } = useProject();
  const [page, setPage] = useState(1);
  const [sort, setSort] = useState('-startTime');
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [device, setDevice] = useState('');
  const [browser, setBrowser] = useState('');
  useEffect(() => {
    const t = setTimeout(() => {
      setSearch(searchInput);
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [searchInput]);
  useEffect(() => setPage(1), [sort, device, browser, projectId]);
  const {
    data,
    isLoading, isError, refetch
  } = useSessions(projectId, page, 20, sort, search, device, browser);
  return <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:w-72">
          <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-faint" />
          <Input value={searchInput} onChange={e => setSearchInput(e.target.value)} placeholder="Search by session, user, or page..." className="pl-8" />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Select value={device} onChange={e => setDevice(e.target.value)}>
            <option value="">All devices</option>
            {DEVICES.map(d => <option key={d} value={d} className="capitalize">
                {d[0].toUpperCase() + d.slice(1)}
              </option>)}
          </Select>
          <Select value={browser} onChange={e => setBrowser(e.target.value)}>
            <option value="">All browsers</option>
            {BROWSERS.map(b => <option key={b} value={b}>
                {b}
              </option>)}
          </Select>
          <Select value={sort} onChange={e => setSort(e.target.value)}>
            {SORTS.map(s => <option key={s.value} value={s.value}>
                {s.label}
              </option>)}
          </Select>
          <ExportButton projectId={projectId} type="sessions" format="csv">
              <Download size={14} /> Export
            </ExportButton>
        </div>
      </div>

      <Card className="overflow-hidden">
        {isError ? <QueryError title="Could not load sessions" retry={refetch} /> : isLoading ? <div className="space-y-2 p-5">
            {Array.from({
          length: 8
        }).map((_, i) => <Skeleton key={i} className="h-10" />)}
          </div> : !data || data.items.length === 0 ? <EmptyState icon={ListTree} title="No sessions yet" description="Once the tracker starts sending events for this project, sessions will show up here." /> : <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-border text-xs text-muted">
                    <th className="px-5 py-3 font-normal">Session</th>
                    <th className="px-5 py-3 font-normal">Entry page</th>
                    <th className="px-5 py-3 font-normal">Device</th>
                    <th className="px-5 py-3 font-normal">Duration</th>
                    <th className="px-5 py-3 font-normal">Events</th>
                    <th className="px-5 py-3 font-normal">Started</th>
                    <th className="px-5 py-3 font-normal">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map(s => <tr key={s.sessionId} onClick={() => router.push(`/sessions/${encodeURIComponent(s.sessionId)}`)} className="cursor-pointer border-b border-border/60 transition-colors last:border-0 hover:bg-elevated">
                      <td className="px-5 py-3 font-mono text-xs text-ink">{s.sessionId.slice(0, 8)}…</td>
                      <td className="px-5 py-3 text-xs text-muted">{truncateUrl(s.entryPage || '—', 28)}</td>
                      <td className="px-5 py-3">
                        <DeviceBadge device={s.device} />
                      </td>
                      <td className="px-5 py-3 font-mono text-xs tabular-nums text-ink">
                        {formatDuration(s.duration)}
                      </td>
                      <td className="px-5 py-3 font-mono text-xs tabular-nums text-ink">{s.eventsCount}</td>
                      <td className="px-5 py-3 text-xs text-muted">{formatDateTime(s.startTime)}</td>
                      <td className="px-5 py-3">
                        <Badge tone={s.isActive ? 'teal' : 'neutral'}>{s.isActive ? 'active' : 'ended'}</Badge>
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