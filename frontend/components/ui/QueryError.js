import { AlertCircle } from 'lucide-react';
import { Button } from './Button';
import { EmptyState } from './EmptyState';

export function QueryError({ title, retry }) {
  return <EmptyState
    icon={AlertCircle}
    title={title}
    description="The request failed. Check your connection or dashboard access and try again."
    action={<Button onClick={() => retry()}>Retry</Button>}
  />;
}
