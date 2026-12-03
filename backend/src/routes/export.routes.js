import { Router } from 'express';
import { exportData } from '../controllers/export.controller';
import { validateQuery } from '../middleware/validateRequest';
import { exportQuerySchema } from '../validators/common.validator';
const router = Router();
router.get('/', validateQuery(exportQuerySchema), exportData);
export default router;