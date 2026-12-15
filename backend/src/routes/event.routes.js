import { Router } from 'express';
import { ingestEvents } from '../controllers/event.controller';
import { validateBody } from '../middleware/validateRequest';
import { ingestEventSchema } from '../validators/event.validator';
const router = Router();
router.post('/', validateBody(ingestEventSchema), ingestEvents);
export default router;