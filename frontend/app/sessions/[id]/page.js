'use client';

import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, Clock, Eye, Activity, ArrowRightFromLine, ArrowLeftToLine } from 'lucide-react';
import { useProject } from '@/components/providers/ProjectProvider';
import { useSessionDetail } from '@/hooks/useSessions';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { DeviceBadge } from '@/components/dashboard/DeviceBadge';
import { QueryError } from '@/components/ui/QueryError';
import { Skeleton } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/EmptyState';
import { EventTimeline } from '@/components/dashboard/EventTimeline';
import { formatDateTime, formatDuration, truncateUrl } from '@/lib/utils';
function sessionIdFromRoute(segment) {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}
export default function SessionDetailPage() {
  const params = useParams();
  const { projectId } = useProject();
  const router = useRouter();
  const {
    data,
    isLoading,
    isError, error, refetch
  } = useSessionDetail(projectId, sessionIdFromRoute(params.id));
  return <div className="space-y-5">
      <Button variant="ghost" size="sm" onClick={() => router.push('/sessions')} className="-ml-2">
        <ArrowLeft size={14} /> Back to sessions
      </Button>

      {isLoading ? <div className="space-y-4">
          <Skeleton className="h-32" />
          <Skeleton className="h-96" />
        </div> : isError && error?.response?.status !== 404 ? <Card>
          <QueryError title="Could not load session" retry={refetch} />
        </Card> : !data ? <Card>
          <EmptyState icon={Activity} title="Session not found" description="It may have been pruned, or the ID is wrong." />
        </Card> : <>
          <Card className="p-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="font-mono text-xs text-faint">SESSION</p>
                <p className="font-mono text-sm text-ink">{data.session.sessionId}</p>
                <p className="mt-1 font-mono text-xs text-faint">user · {data.session.userId}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <DeviceBadge device={data.session.device} />
                {data.session.browser && <Badge tone="neutral">{data.session.browser}</Badge>}
                {data.session.os && <Badge tone="neutral">{data.session.os}</Badge>}
                <Badge tone={data.session.isActive ? 'teal' : 'neutral'}>
                  {data.session.isActive ? 'active' : 'ended'}
                </Badge>
              </div>
            </div>

            <div className="mt-5 grid grid-cols-2 gap-4 border-t border-border pt-4 sm:grid-cols-4">
              <Stat icon={Clock} label="Duration" value={formatDuration(data.session.duration)} />
              <Stat icon={Eye} label="Page views" value={String(data.session.pageViews)} />
              <Stat icon={Activity} label="Events" value={String(data.session.eventsCount)} />
              <Stat icon={Clock} label="Started" value={formatDateTime(data.session.startTime)} />
            </div>

            <div className="mt-4 grid grid-cols-1 gap-3 border-t border-border pt-4 text-xs sm:grid-cols-2">
              <div className="flex items-center gap-2 text-muted">
                <ArrowRightFromLine size={13} className="text-faint" />
                Entry: <span className="font-mono text-ink">{truncateUrl(data.session.entryPage || '—', 40)}</span>
              </div>
              <div className="flex items-center gap-2 text-muted">
                <ArrowLeftToLine size={13} className="text-faint" />
                Exit: <span className="font-mono text-ink">{truncateUrl(data.session.exitPage || '—', 40)}</span>
              </div>
            </div>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Journey</CardTitle>
            </CardHeader>
            <CardContent className="pt-2">
              <EventTimeline events={data.timeline} />
            </CardContent>
          </Card>
        </>}
    </div>;
}
function Stat({
  icon: Icon,
  label,
  value
}) {
  return <div>
      <div className="mb-1 flex items-center gap-1.5 text-faint">
        <Icon size={12} />
        <span className="text-[11px]">{label}</span>
      </div>
      <p className="font-mono text-sm text-ink">{value}</p>
    </div>;
}