import { Router } from 'express';
import { getHeatmap } from '../controllers/heatmap.controller';
import { validateQuery } from '../middleware/validateRequest';
import { heatmapQuerySchema } from '../validators/common.validator';
const router = Router();
router.get('/', validateQuery(heatmapQuerySchema), getHeatmap);
export default router;