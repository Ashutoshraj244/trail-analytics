import { Router } from 'express';
import { ingestEvents } from '../controllers/event.controller';
import { requireIngestProject } from '../middleware/ingestProject';
import { validateBody } from '../middleware/validateRequest';
import { ingestEventSchema } from '../validators/event.validator';

export function eventRoutes(limits, ingestAccess = requireIngestProject) {
  const router = Router();
  router.post('/', validateBody(ingestEventSchema), ingestAccess, limits.ingestProject, limits.eventVolume, ingestEvents);
  return router;
}
