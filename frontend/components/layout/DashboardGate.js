'use client';

import { useSession } from 'next-auth/react';
import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useProject } from '@/components/providers/ProjectProvider';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { endpoints } from '@/services/api';
import { getDashboardToken, setDashboardToken } from '@/services/dashboardAccess';

export function DashboardGate({ children }) {
  const { projectId } = useProject();
  const { status } = useSession();
  if (status !== 'authenticated') {
    return <div className="mx-auto max-w-md rounded-xl border border-border bg-surface p-6">
      <h2 className="font-display text-xl text-ink">Project dashboard</h2>
      <p className="mt-2 text-sm text-muted">Sign in to continue.</p>
    </div>;
  }
  return <ProjectGate key={projectId} projectId={projectId}>{children}</ProjectGate>;
}

function ProjectGate({ projectId, children }) {
  const queryClient = useQueryClient();
  const [unlocked, setUnlocked] = useState(() => Boolean(getDashboardToken(projectId)));
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const [demoPending, setDemoPending] = useState(false);
  const [token, setToken] = useState('');

  async function unlock(event) {
    event.preventDefault();
    const submittedToken = token.trim();
    setPending(true);
    setError('');
    try {
      await endpoints.verifyAccess(projectId, submittedToken);
      setDashboardToken(projectId, submittedToken);
      setUnlocked(true);
    } catch (failure) {
      const denied = [401, 403].includes(failure.response?.status);
      setError(denied ? 'This token could not unlock the selected project.' : 'Could not verify access. Check the API connection and try again.');
    } finally {
      setPending(false);
    }
  }

  async function fillDemoToken() {
    setDemoPending(true);
    setError('');
    try {
      setToken(await endpoints.demoToken());
    } catch (failure) {
      setError(failure.response?.status === 404 ? 'Demo mode is not available on this site.' : 'Could not load the demo token. Try again.');
    } finally {
      setDemoPending(false);
    }
  }

  if (unlocked) {
    return <>
      <div className="mb-3 flex justify-end">
        <Button variant="ghost" onClick={() => {
          setDashboardToken(projectId, null);
          queryClient.clear();
          setToken('');
          setUnlocked(false);
        }}>Lock dashboard</Button>
      </div>
      {children}
    </>;
  }

  return <form onSubmit={unlock} className="mx-auto max-w-md space-y-4 rounded-xl border border-border bg-surface p-6">
    <h2 className="font-display text-xl text-ink">Unlock {projectId}</h2>
    <label className="block space-y-2 text-sm text-ink">
      <span>Dashboard token</span>
      <Input required name="token" type="password" minLength={32} maxLength={128} autoComplete="off" value={token} onChange={event => setToken(event.target.value)} disabled={pending || demoPending} />
    </label>
    {error && <p role="alert" className="text-sm text-rose-500">{error}</p>}
    <div className="flex flex-wrap gap-2">
      <Button type="submit" disabled={pending || demoPending}>{pending ? 'Verifying…' : 'Unlock dashboard'}</Button>
      {projectId === 'demo-project' && <Button type="button" variant="outline" disabled={pending || demoPending} onClick={fillDemoToken}>
        {demoPending ? 'Loading demo…' : 'Enter demo mode'}
      </Button>}
    </div>
  </form>;
}
