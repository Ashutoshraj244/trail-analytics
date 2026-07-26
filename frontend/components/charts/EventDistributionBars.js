'use client';

import { formatNumber } from '@/lib/utils';
const LABELS = {
  page_view: 'Page views',
  click: 'Clicks',
  page_leave: 'Page leaves',
  scroll_depth: 'Scroll milestones',
  session_start: 'Session starts',
  session_end: 'Session ends',
  visibility_change: 'Visibility changes',
  performance: 'Performance pings',
  rage_click: 'Rage clicks',
  dead_click: 'Dead clicks'
};
const COLORS = ['bg-amber', 'bg-teal', 'bg-rose', 'bg-amber/60', 'bg-teal/60', 'bg-rose/60'];
export function EventDistributionBars({
  data
}) {
  const max = Math.max(1, ...data.map(d => d.count));
  if (data.length === 0) {
    return <p className="py-8 text-center text-xs text-muted">No events in this range yet.</p>;
  }
  return <div className="space-y-3">
      {data.slice(0, 8).map((d, i) => <div key={d.eventType} className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="text-ink">{LABELS[d.eventType] ?? d.eventType}</span>
            <span className="tabular-nums text-muted">{formatNumber(d.count)}</span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-elevated">
            <div className={`h-full rounded-full ${COLORS[i % COLORS.length]}`} style={{
          width: `${Math.max(4, d.count / max * 100)}%`
        }} />
          </div>
        </div>)}
    </div>;
}