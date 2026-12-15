'use client';

import { useState } from 'react';
import { useProject } from '@/components/providers/ProjectProvider';
import { endpoints, apiUrl } from '@/services/api';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';

export default function ProjectsPage() {
  const { projects, projectId, projectQuery, setProjectId } = useProject();
  const [creating, setCreating] = useState(false);
  const project = projects?.find(entry => entry.id === projectId);
  return <div className="mx-auto max-w-2xl space-y-4">
    <div className="flex items-center justify-between">
      <h2 className="font-display text-xl font-semibold text-ink">Projects</h2>
      {project && <Button onClick={() => setCreating(!creating)}>{creating ? 'Cancel' : 'New project'}</Button>}
    </div>
    {projectQuery.isError ? <Button onClick={() => projectQuery.refetch()}>Retry loading projects</Button> :
      projectQuery.isPending ? <p className="text-sm text-muted">Loading projects…</p> :
      <ProjectForm key={creating ? 'new' : project?.id ?? 'new'} project={creating ? null : project}
        onSaved={async id => {
          await projectQuery.refetch();
          setProjectId(id);
          setCreating(false);
        }} />}
  </div>;
}

function ProjectForm({ project, onSaved }) {
  const [saving, setSaving] = useState(false);
  const [archive, confirmArchive] = useState(false);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const snippet = project ? `<script src="/tracker.js"></script>
<script>
  Analytics.init(${JSON.stringify({ projectId: project.id, apiUrl: apiUrl.replace(/\/$/, '') + '/events' }).replaceAll('<', '\\u003c')});
</script>` : '';

  async function run(action) {
    setError('');
    setNote('');
    setSaving(true);
    try { await action(); } catch (failure) {
      setError(failure.response?.data?.message || 'Could not save project settings.');
    } finally { setSaving(false); }
  }

  return <form className="space-y-4 rounded-xl border border-border bg-surface p-6" onSubmit={event => {
    event.preventDefault();
    const { name, websiteUrl, origins } = Object.fromEntries(new FormData(event.currentTarget));
    const input = { name, websiteUrl, allowedOrigins: origins.split(',').map(origin => origin.trim()).filter(Boolean) };
    void run(async () => {
      const saved = await (project ? endpoints.updateProject(project.id, input) : endpoints.createProject(input));
      await onSaved(saved.id);
      setNote('Project saved.');
    });
  }}>
    <label className="block space-y-2 text-sm">Project name<Input name="name" defaultValue={project?.name} maxLength={100} required /></label>
    <label className="block space-y-2 text-sm">Website URL<Input name="websiteUrl" type="url" defaultValue={project?.websiteUrl} /></label>
    <label className="block space-y-2 text-sm">
      Allowed origins
      <Input name="origins" defaultValue={project?.allowedOrigins?.join(', ')} placeholder="https://example.com" />
    </label>
    <p className="text-xs text-muted">Separate origins with commas. Leave empty to accept events from any origin.</p>
    {project && <label className="block space-y-2 text-sm">
      Tracking snippet
      <span className="block text-xs text-muted">Serve tracker.js on your site, then add this snippet.</span>
      <textarea readOnly value={snippet} rows={5} className="w-full rounded-md border border-border bg-elevated p-2 font-mono text-xs" />
    </label>}
    {error && <p role="alert" className="text-sm text-rose">{error}</p>}
    {note && <p role="status" className="text-sm text-teal">{note}</p>}
    <div className="flex flex-wrap items-center gap-2">
      <Button type="submit" variant="primary" disabled={saving}>{project ? 'Save settings' : 'Create project'}</Button>
      {project && <Button type="button" variant="outline" disabled={saving} onClick={() => {
        if (!archive) return confirmArchive(true);
        void run(async () => {
          await endpoints.archiveProject(project.id);
          await onSaved(null);
        });
      }}>{archive ? 'Confirm archive' : 'Archive project'}</Button>}
      {archive && <p className="text-xs text-muted">Stops tracking and keeps existing analytics data.</p>}
    </div>
  </form>;
}
