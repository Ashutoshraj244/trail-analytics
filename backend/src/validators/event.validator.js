import { z } from 'zod';
import { projectIdSchema } from './common.validator';

import { MAX_FUTURE_SKEW_MS } from '../config/eventTime';

const optionalText = z.string().nullish();
const startMetadata = z.object({
  browser: optionalText, os: optionalText, device: optionalText, referrer: optionalText,
  utm: z.object({
    source: optionalText, medium: optionalText, campaign: optionalText,
    term: optionalText, content: optionalText
  }).nullish()
});

// Events the SDK emits automatically. Custom events from Analytics.track()
// aren't restricted to this list — eventType just needs to be a non-empty
// string — but the dashboard's prebuilt charts are built around these.
const singleEventSchema = z.object({
  eventId: z.string().min(1).max(128),
  projectId: projectIdSchema,
  sessionId: z.string().min(1).max(128),
  userId: z.string().min(1).max(128),
  eventType: z.string().min(1).max(64),
  pageUrl: z.string().min(1).max(2048),
  timestamp: z.union([z.string().max(64), z.number()])
    .refine(value => Number.isFinite(new Date(value).getTime()), 'Invalid event timestamp')
    .refine(value => new Date(value).getTime() <= Date.now() + MAX_FUTURE_SKEW_MS, 'Timestamp too far in the future'),
  metadata: z.record(z.string(), z.unknown()).optional().default({})
}).refine(event => event.eventType !== 'session_start' || startMetadata.safeParse(event.metadata).success,
  { path: ['metadata'], message: 'Invalid session start metadata' });

// The tracker batches events, so the body can be one event or an array of them.
export const ingestEventSchema = z.union([singleEventSchema, z.array(singleEventSchema).min(1).max(200)]);
