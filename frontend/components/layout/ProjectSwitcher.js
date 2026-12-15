'use client';

import Link from 'next/link';
import { useProject } from '@/components/providers/ProjectProvider';

export function ProjectSwitcher() {
  const { projects, projectId, setProjectId } = useProject();
  if (!projectId) return <Link href="/projects" className="text-sm text-amber">Projects</Link>;
  return <select aria-label="Select project" value={projectId} onChange={event => setProjectId(event.target.value)}
    className="h-9 max-w-36 rounded-md border border-border bg-elevated px-2 text-sm text-ink sm:max-w-48">
    {projects.map(project => <option key={project.id} value={project.id}>{project.name}</option>)}
  </select>;
}
