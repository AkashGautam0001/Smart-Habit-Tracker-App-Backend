import { Router } from 'express';
import { requireAuth } from '../middleware/auth';
import { requirePro } from '../middleware/planGate';
import {
  getOverview,
  getCalendar,
  getDayDetail,
  getRange,
  getHeatmap,
  getSubjects,
  getBestHours,
  getHabitStats,
} from '../controllers/analyticsController';

const router = Router();

router.use(requireAuth);

// Free + Pro
router.get('/overview',  getOverview);
router.get('/calendar',  getCalendar);
router.get('/day',       getDayDetail);
router.get('/range',     getRange);          // Free ≤31 days, Pro unlimited

// Pro only
router.get('/heatmap',      requirePro, getHeatmap);
router.get('/subjects',     requirePro, getSubjects);
router.get('/best-hours',   requirePro, getBestHours);
router.get('/habits-stats', requirePro, getHabitStats);

export default router;
