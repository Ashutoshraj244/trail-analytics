import { Card } from '@/components/ui/Card';
import { cn } from '@/lib/utils';
export function KpiCard({
  label,
  value,
  suffix,
  icon: Icon,
  tone = 'ink'
}) {
  const toneClass = {
    ink: 'text-ink',
    amber: 'text-amber',
    teal: 'text-teal',
    rose: 'text-rose'
  }[tone];
  return <Card className="p-5">
      <div className="mb-3 flex items-center justify-between">
        <p className="text-xs text-muted">{label}</p>
        <Icon size={14} className="text-faint" />
      </div>
      <p className={cn('font-mono text-[26px] font-medium leading-none tabular-nums', toneClass)}>
        {value}
        {suffix && <span className="ml-1 text-sm text-faint">{suffix}</span>}
      </p>
    </Card>;
}