import { Router } from 'express';
import { listSessions, getSession } from '../controllers/session.controller';
import { validateQuery } from '../middleware/validateRequest';
import { paginationSchema } from '../validators/common.validator';
const router = Router();
router.get('/', validateQuery(paginationSchema), listSessions);
router.get('/:id', getSession);
export default router;