import { Router } from 'express';
import { insightController } from '../controllers/insight.controller';
import { validateBody } from '../middleware/validateRequest';
import { projectQuerySchema } from '../validators/common.validator';
import { ApiError } from '../utils/ApiError';
const router = Router();
router.post('/analyze', validateBody(projectQuerySchema), insightController.analyze);
router.get('/:projectId', (req, _res, next) => {
  if (req.params.projectId !== req.dashboardProject) {
    return next(new ApiError(403, 'Dashboard token cannot access this project'));
  }
  next();
}, insightController.getInsights);
export default router;