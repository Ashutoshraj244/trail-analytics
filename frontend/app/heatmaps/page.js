'use client';

import { useState } from 'react';
import { Flame, MousePointerClick } from 'lucide-react';
import { useProject } from '@/components/providers/ProjectProvider';
import { usePages } from '@/hooks/usePages';
import { useHeatmap } from '@/hooks/useHeatmap';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/Card';
import { Select } from '@/components/ui/Select';
import { QueryError } from '@/components/ui/QueryError';
import { Skeleton } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/EmptyState';
import { HeatmapCanvas } from '@/components/dashboard/HeatmapCanvas';
export default function HeatmapsPage() {
  const {
    projectId,
    days
  } = useProject();
  const {
    data: pages,
    isLoading: pagesLoading,
    isError: pagesError,
    refetch: retryPages
  } = usePages(projectId, days);
  const [chosenPage, setChosenPage] = useState(null);
  const [opacity, setOpacity] = useState(80);
  const [mode, setMode] = useState('density');
  const selectedPage = pages?.some(page => page.pageUrl === chosenPage)
    ? chosenPage : pages?.[0]?.pageUrl;
  const {
    data: heatmap,
    isLoading: heatmapLoading,
    isError: heatmapError,
    refetch: retryHeatmap
  } = useHeatmap(projectId, selectedPage);
  if (pagesLoading) return <Skeleton className="h-96" />;
  if (pagesError) return <Card><QueryError title="Could not load pages" retry={retryPages} /></Card>;
  if (!pages || pages.length === 0) {
    return <Card>
        <EmptyState icon={Flame} title="No pages tracked yet" description="Heatmaps need click data first — browse a tracked site for a bit, then come back." />
      </Card>;
  }
  return <div className="space-y-4">
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Click heatmap</CardTitle>
            <CardDescription>
              Clicks are normalized across screen sizes and bucketed into a grid, so this works across devices.
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent className="space-y-4 pt-3">
          <div className="flex flex-wrap items-center gap-3">
            <Select value={selectedPage ?? ''} onChange={e => setChosenPage(e.target.value)} className="min-w-[220px]">
              {pages.map(p => <option key={p.pageUrl} value={p.pageUrl}>
                  {p.pageUrl} ({p.clicks} clicks)
                </option>)}
            </Select>

            <div className="flex items-center gap-1 rounded-md border border-border p-0.5">
              {['dots', 'density'].map(m => <button key={m} onClick={() => setMode(m)} className={`rounded px-3 py-1.5 text-xs capitalize transition-colors ${mode === m ? 'bg-elevated text-ink' : 'text-muted hover:text-ink'}`}>
                  {m}
                </button>)}
            </div>

            <div className="flex items-center gap-2 text-xs text-muted">
              Opacity
              <input type="range" min={20} max={100} value={opacity} onChange={e => setOpacity(Number(e.target.value))} className="accent-amber" />
            </div>

            {heatmap && <span className="ml-auto flex items-center gap-1.5 font-mono text-xs text-faint">
                <MousePointerClick size={12} /> {heatmap.totalClicks} clicks captured
              </span>}
          </div>

          {heatmapError ? <QueryError title="Could not load heatmap" retry={retryHeatmap} /> : heatmapLoading || !heatmap ? <Skeleton className="aspect-[16/10] w-full" /> : <HeatmapCanvas points={heatmap.points} pageUrl={heatmap.pageUrl} opacity={opacity} mode={mode} />}
        </CardContent>
      </Card>

      <p className="text-xs text-faint">
        Note: this renders a normalized viewport grid rather than an actual screenshot of the page — wiring up a
        screenshot service (Puppeteer, Browserless, etc.) to render the real page underneath is a natural next step.
      </p>
    </div>;
}