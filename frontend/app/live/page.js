'use client';

import { Radio, Wifi, WifiOff } from 'lucide-react';
import { useProject } from '@/components/providers/ProjectProvider';
import { useLiveVisitors } from '@/hooks/useLiveVisitors';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { relativeTime, truncateUrl } from '@/lib/utils';
export default function LivePage() {
  const {
    projectId
  } = useProject();
  const {
    count,
    feed,
    connected,
    connectionError
  } = useLiveVisitors(projectId);
  return <div className="space-y-4">
      <Card className="p-6">
        <div className="flex items-center justify-between">
          <div>
            <p className="flex items-center gap-2 text-xs text-muted">
              {connected ? <Wifi size={13} className="text-teal" /> : <WifiOff size={13} className="text-rose" />}
              {connected ? 'Live — connected' : connectionError ? 'Unable to connect. Check dashboard access.' : 'Connecting…'}
            </p>
            <p className="mt-2 font-mono text-4xl tabular-nums text-ink">{count}</p>
            <p className="mt-1 text-xs text-muted">active visitor{count === 1 ? '' : 's'} right now</p>
          </div>
          <span className="relative flex h-3 w-3">
            <span className="absolute inline-flex h-full w-full animate-pulse-dot rounded-full bg-teal opacity-75" />
            <span className="relative inline-flex h-3 w-3 rounded-full bg-teal" />
          </span>
        </div>
      </Card>

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Event stream</CardTitle>
            <CardDescription>Events as they're ingested, for this project</CardDescription>
          </div>
        </CardHeader>
        <CardContent className="pt-2">
          {feed.length === 0 ? <EmptyState icon={Radio} title="Waiting for activity" description="As visitors interact with a tracked site, events will stream in here live." /> : <ul className="divide-y divide-border">
              {feed.map((e, i) => <li key={`${e.sessionId}-${e.timestamp}-${i}`} className="flex items-center justify-between py-2.5 text-sm">
                  <div className="flex items-center gap-3">
                    <span className="h-1.5 w-1.5 rounded-full bg-amber" />
                    <span className="text-ink">{e.eventType.replace(/_/g, ' ')}</span>
                    <span className="font-mono text-xs text-faint">{truncateUrl(e.pageUrl, 36)}</span>
                  </div>
                  <span className="font-mono text-[11px] text-faint">{relativeTime(e.timestamp)}</span>
                </li>)}
            </ul>}
        </CardContent>
      </Card>
    </div>;
}