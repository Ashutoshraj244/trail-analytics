import { Router } from 'express';
import { exportData } from '../controllers/export.controller';
const router = Router();
router.get('/', exportData);
export default router;