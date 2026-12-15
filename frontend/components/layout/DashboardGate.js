'use client';

import Link from 'next/link';
import { Fragment } from 'react';
import { usePathname } from 'next/navigation';
import { useAccount } from '@/components/providers/AccountProvider';
import { useProject } from '@/components/providers/ProjectProvider';
import { Button } from '@/components/ui/Button';

export function DashboardGate({ children }) {
  const { account } = useAccount();
  const { projectId, projectQuery } = useProject();
  const path = usePathname();
  if (account && path === '/projects') return children;
  if (account && projectId) return <Fragment key={account.id + ':' + projectId}>{children}</Fragment>;
  return <div className="mx-auto max-w-md space-y-3 rounded-xl border border-border bg-surface p-6">
    <h2 className="font-display text-xl text-ink">Project dashboard</h2>
    {!account ? <p className="text-sm text-muted">Sign in to continue.</p> :
      projectQuery.isPending ? <p className="text-sm text-muted">Loading projects…</p> :
      projectQuery.isError ? <Button onClick={() => projectQuery.refetch()}>Retry loading projects</Button> :
      <Link className="text-sm text-amber underline" href="/projects">Create a project</Link>}
  </div>;
}
