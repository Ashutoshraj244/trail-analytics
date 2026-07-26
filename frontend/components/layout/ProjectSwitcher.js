'use client';

import { useState } from 'react';
import { ChevronDown, Check } from 'lucide-react';
import { useProject } from '@/components/providers/ProjectProvider';
import { cn } from '@/lib/utils';
export function ProjectSwitcher() {
  const {
    projectId,
    setProjectId
  } = useProject();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(projectId);
  return <div className="relative">
      <button onClick={() => {
      setDraft(projectId);
      setOpen(v => !v);
    }} className="flex h-9 items-center gap-2 rounded-md border border-border bg-elevated px-3 text-sm text-ink hover:bg-surface">
        <span className="h-1.5 w-1.5 rounded-full bg-teal" />
        <span className="font-mono text-xs">{projectId}</span>
        <ChevronDown size={14} className="text-faint" />
      </button>

      {open && <div className="absolute right-0 top-11 z-20 w-72 rounded-lg border border-border bg-elevated p-3 shadow-2xl animate-slide-up">
          <p className="mb-2 text-[11px] uppercase tracking-wide text-faint">Project ID</p>
          <input autoFocus value={draft} onChange={e => setDraft(e.target.value)} onKeyDown={e => {
        if (e.key === 'Enter' && draft.trim()) {
          setProjectId(draft.trim());
          setOpen(false);
        }
        if (e.key === 'Escape') setOpen(false);
      }} className="h-9 w-full rounded-md border border-border bg-surface px-3 font-mono text-xs text-ink outline-none focus:border-amber/60" placeholder="e.g. demo-project" />
          <p className="mt-2 text-[11px] text-faint">
            This is whatever <code className="rounded bg-surface px-1 py-0.5">projectId</code> you passed to{' '}
            <code className="rounded bg-surface px-1 py-0.5">Analytics.init()</code> in the tracker snippet.
          </p>
          <button onClick={() => {
        if (draft.trim()) {
          setProjectId(draft.trim());
          setOpen(false);
        }
      }} className={cn('mt-3 flex h-8 w-full items-center justify-center gap-1.5 rounded-md bg-amber text-xs font-medium text-canvas hover:bg-amber/90')}>
            <Check size={13} /> Switch project
          </button>
        </div>}
    </div>;
}