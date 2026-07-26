import { Router } from 'express';
import { insightController } from '../controllers/insight.controller';
const router = Router();
router.post('/analyze', insightController.analyze);
router.get('/:projectId', insightController.getInsights);
export default router;