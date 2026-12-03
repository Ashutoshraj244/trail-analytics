import { Router } from 'express';
import { listUsers, getUser } from '../controllers/user.controller';
import { validateQuery } from '../middleware/validateRequest';
import { paginationSchema, projectQuerySchema } from '../validators/common.validator';
const router = Router();
router.get('/', validateQuery(paginationSchema), listUsers);
router.get('/:id', validateQuery(projectQuerySchema), getUser);
export default router;