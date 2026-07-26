'use client';

import { useProject } from '@/components/providers/ProjectProvider';
import { Select } from '@/components/ui/Select';
const RANGES = [{
  label: 'Last 7 days',
  value: 7
}, {
  label: 'Last 14 days',
  value: 14
}, {
  label: 'Last 30 days',
  value: 30
}, {
  label: 'Last 90 days',
  value: 90
}];
export function DateRangeSelect() {
  const {
    days,
    setDays
  } = useProject();
  return <Select value={days} onChange={e => setDays(Number(e.target.value))}>
      {RANGES.map(r => <option key={r.value} value={r.value}>
          {r.label}
        </option>)}
    </Select>;
}