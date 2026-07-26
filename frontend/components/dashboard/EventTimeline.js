import { Eye, LogOut, MousePointerClick, ArrowDownToLine, Flame, CircleSlash, PlayCircle, StopCircle, Gauge, EyeOff, Circle } from 'lucide-react';
import { formatTime, truncateUrl } from '@/lib/utils';
const META = {
  page_view: {
    icon: Eye,
    label: 'Page view',
    tone: 'text-teal'
  },
  page_leave: {
    icon: LogOut,
    label: 'Page leave',
    tone: 'text-muted'
  },
  click: {
    icon: MousePointerClick,
    label: 'Click',
    tone: 'text-amber'
  },
  scroll_depth: {
    icon: ArrowDownToLine,
    label: 'Scroll depth',
    tone: 'text-muted'
  },
  rage_click: {
    icon: Flame,
    label: 'Rage click',
    tone: 'text-rose'
  },
  dead_click: {
    icon: CircleSlash,
    label: 'Dead click',
    tone: 'text-rose'
  },
  session_start: {
    icon: PlayCircle,
    label: 'Session start',
    tone: 'text-teal'
  },
  session_end: {
    icon: StopCircle,
    label: 'Session end',
    tone: 'text-muted'
  },
  performance: {
    icon: Gauge,
    label: 'Performance',
    tone: 'text-muted'
  },
  visibility_change: {
    icon: EyeOff,
    label: 'Visibility change',
    tone: 'text-muted'
  }
};
function describe(evt) {
  const m = evt.metadata ?? {};
  switch (evt.eventType) {
    case 'click':
      return m.selector ? `on ${m.selector}${m.text ? ` — “${m.text}”` : ''}` : null;
    case 'scroll_depth':
      return m.depth ? `reached ${m.depth}%` : null;
    case 'page_leave':
      return m.timeOnPageSeconds ? `spent ${m.timeOnPageSeconds}s on page` : null;
    case 'performance':
      return m.pageLoadMs ? `loaded in ${m.pageLoadMs}ms` : null;
    case 'rage_click':
      return m.selector ? `${m.clicksInWindow ?? ''} clicks on ${m.selector}` : null;
    case 'dead_click':
      return m.selector ? `on ${m.selector}` : null;
    case 'visibility_change':
      return m.state ? `tab ${m.state}` : null;
    default:
      return null;
  }
}
export function EventTimeline({
  events
}) {
  if (events.length === 0) {
    return <p className="py-10 text-center text-xs text-muted">No events recorded for this session.</p>;
  }
  return <ol className="relative space-y-0 pl-1">
      {events.map((evt, i) => {
      const meta = META[evt.eventType] ?? {
        icon: Circle,
        label: evt.eventType,
        tone: 'text-muted'
      };
      const Icon = meta.icon;
      const detail = describe(evt);
      const isLast = i === events.length - 1;
      return <li key={evt._id || evt.eventId} className="relative flex gap-3 pb-5">
            {!isLast && <span className="absolute left-[13px] top-6 h-full w-px bg-border" />}
            <span className="z-10 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-border bg-elevated">
              <Icon size={13} className={meta.tone} />
            </span>
            <div className="flex-1 pt-0.5">
              <div className="flex items-baseline justify-between gap-3">
                <p className="text-sm text-ink">
                  {meta.label}
                  {detail && <span className="text-muted"> · {detail}</span>}
                </p>
                <span className="shrink-0 font-mono text-[11px] tabular-nums text-faint">
                  {formatTime(evt.timestamp)}
                </span>
              </div>
              <p className="font-mono text-[11px] text-faint">{truncateUrl(evt.pageUrl, 48)}</p>
            </div>
          </li>;
    })}
    </ol>;
}