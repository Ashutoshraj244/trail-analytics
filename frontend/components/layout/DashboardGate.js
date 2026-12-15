'use client';

import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useProject } from '@/components/providers/ProjectProvider';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { endpoints } from '@/services/api';
import { getDashboardToken, setDashboardToken } from '@/services/dashboardAccess';

export function DashboardGate({ children }) {
  const { projectId } = useProject();
  return <ProjectGate key={projectId} projectId={projectId}>{children}</ProjectGate>;
}

function ProjectGate({ projectId, children }) {
  const queryClient = useQueryClient();
  const [unlocked, setUnlocked] = useState(() => Boolean(getDashboardToken(projectId)));
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);

  async function unlock(event) {
    event.preventDefault();
    const token = new FormData(event.currentTarget).get('token').trim();
    setPending(true);
    setError('');
    try {
      await endpoints.verifyAccess(projectId, token);
      setDashboardToken(projectId, token);
      setUnlocked(true);
    } catch (failure) {
      const denied = [401, 403].includes(failure.response?.status);
      setError(denied ? 'This token could not unlock the selected project.' : 'Could not verify access. Check the API connection and try again.');
    } finally {
      setPending(false);
    }
  }

  if (unlocked) {
    return <>
      <div className="mb-3 flex justify-end">
        <Button variant="ghost" onClick={() => {
          setDashboardToken(projectId, null);
          queryClient.clear();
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
      <Input required name="token" type="password" minLength={32} maxLength={128} autoComplete="off" />
    </label>
    {error && <p role="alert" className="text-sm text-rose-500">{error}</p>}
    <Button type="submit" disabled={pending}>{pending ? 'Verifying…' : 'Unlock dashboard'}</Button>
  </form>;
}
