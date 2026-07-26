import { z } from 'zod';

// Events the SDK emits automatically. Custom events from Analytics.track()
// aren't restricted to this list — eventType just needs to be a non-empty
// string — but the dashboard's prebuilt charts are built around these.
const knownEventTypes = ['page_view', 'page_leave', 'visibility_change', 'click', 'rage_click', 'dead_click', 'scroll_depth', 'session_start', 'session_end', 'performance'];
const singleEventSchema = z.object({
  eventId: z.string().min(1),
  projectId: z.string().min(1),
  sessionId: z.string().min(1),
  userId: z.string().min(1),
  eventType: z.string().min(1).max(64),
  pageUrl: z.string().min(1),
  timestamp: z.union([z.string(), z.number()]),
  metadata: z.record(z.unknown()).optional().default({})
});

// The tracker batches events, so the body can be one event or an array of them.
export const ingestEventSchema = z.union([singleEventSchema, z.array(singleEventSchema).min(1).max(200)]);