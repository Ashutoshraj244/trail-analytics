'use client';

export function HeatmapCanvas({
  points,
  pageUrl,
  opacity,
  mode
}) {
  const max = Math.max(1, ...points.map(p => p.clicks));
  return <div className="overflow-hidden rounded-lg border border-border">
      {/* fake browser chrome so the viewport reads as "a page", not a blank box */}
      <div className="flex items-center gap-1.5 border-b border-border bg-elevated px-3 py-2">
        <span className="h-2 w-2 rounded-full bg-rose/60" />
        <span className="h-2 w-2 rounded-full bg-amber/60" />
        <span className="h-2 w-2 rounded-full bg-teal/60" />
        <span className="ml-2 truncate rounded bg-surface px-2 py-0.5 font-mono text-[11px] text-muted">
          {pageUrl}
        </span>
      </div>

      <div className="relative w-full bg-elevated" style={{
      aspectRatio: '16 / 10',
      backgroundImage: 'linear-gradient(rgb(var(--border)) 1px, transparent 1px), linear-gradient(90deg, rgb(var(--border)) 1px, transparent 1px)',
      backgroundSize: '32px 32px'
    }}>
        {points.length === 0 && <div className="absolute inset-0 flex items-center justify-center text-xs text-faint">
            No clicks recorded for this page yet
          </div>}

        {points.map((p, i) => {
        const intensity = p.clicks / max;
        const size = mode === 'dots' ? 10 + intensity * 14 : 60 + intensity * 140;
        return <div key={i} className="absolute rounded-full" style={{
          left: `${p.x * 100}%`,
          top: `${p.y * 100}%`,
          width: size,
          height: size,
          transform: 'translate(-50%, -50%)',
          opacity: opacity / 100,
          background: mode === 'dots' ? `rgb(var(--amber) / ${0.35 + intensity * 0.5})` : `radial-gradient(circle, rgb(var(--amber) / ${0.5 * intensity}) 0%, rgb(var(--rose) / ${0.25 * intensity}) 45%, transparent 75%)`,
          filter: mode === 'density' ? 'blur(2px)' : undefined,
          mixBlendMode: mode === 'density' ? 'var(--heatmap-blend)' : undefined
        }} />;
      })}
      </div>
    </div>;
}