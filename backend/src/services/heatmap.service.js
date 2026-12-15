import { eventRepository } from '../repositories/event.repository';
export const heatmapService = {
  // Clicks are stored as raw pixel coordinates plus the viewport they were
  // captured in. We normalize everything to a 0-1 scale so a click on a
  // 1440px screen and a 375px phone land in the same bucket, then bucket
  // into a coarse grid so the dashboard isn't asked to render thousands of
  // individually-positioned dots.
  async clicksForPage(projectId, pageUrl, options) {
    const raw = eventRepository.heatmapClicks(projectId, pageUrl, options);
    const GRID = 40; // 40x40 buckets across the normalized page
    const buckets = new Map();
    let totalClicks = 0;
    for await (const r of raw) {
      totalClicks++;
      const meta = r.metadata;
      if (!meta || !Number.isFinite(meta.x) || !Number.isFinite(meta.y)) continue;
      const hasWidth = Number.isFinite(meta.viewportWidth) && meta.viewportWidth > 0;
      const hasHeight = Number.isFinite(meta.viewportHeight) && meta.viewportHeight > 0;
      if (meta.coordinateSpace === 'viewport' && (!hasWidth || !hasHeight)) continue;
      // Legacy events did not store the scroll offset. Keep their original
      // approximation and clamp them to the grid.
      const vw = hasWidth ? meta.viewportWidth : 1440;
      const vh = hasHeight ? meta.viewportHeight : 900;
      const nx = Math.min(1, Math.max(0, meta.x / vw));
      const ny = Math.min(1, Math.max(0, meta.y / vh));
      const bx = Math.round(nx * GRID);
      const by = Math.round(ny * GRID);
      const key = `${bx}:${by}`;
      const existing = buckets.get(key);
      if (existing) {
        existing.clicks += 1;
      } else {
        buckets.set(key, {
          x: bx / GRID,
          y: by / GRID,
          clicks: 1
        });
      }
    }
    return {
      pageUrl,
      totalClicks,
      points: Array.from(buckets.values()).sort((a, b) => b.clicks - a.clicks)
    };
  }
};