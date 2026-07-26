import { Monitor, Smartphone, Tablet } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
export function DeviceBadge({
  device
}) {
  if (!device) return <Badge tone="neutral">unknown</Badge>;
  const Icon = device === 'mobile' ? Smartphone : device === 'tablet' ? Tablet : Monitor;
  return <Badge tone="neutral" className="capitalize">
      <Icon size={11} /> {device}
    </Badge>;
}