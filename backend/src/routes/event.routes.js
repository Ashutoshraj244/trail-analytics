import { Router } from 'express';
import { ingestEvents } from '../controllers/event.controller';
import { validateBody } from '../middleware/validateRequest';
import { ingestEventSchema } from '../validators/event.validator';
import { ingestRateLimiter } from '../middleware/rateLimiter';
const router = Router();
router.post('/', ingestRateLimiter, validateBody(ingestEventSchema), ingestEvents);
export default router;