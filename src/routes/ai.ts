import { Router } from 'express';
import { requireAuth } from '../middleware/auth';
import { requirePro }  from '../middleware/planGate';
import { dailyReview, weeklyReview, studyPlan, smartReminder } from '../controllers/aiController';

const router = Router();

router.use(requireAuth, requirePro);

router.post('/daily-review',  dailyReview);
router.post('/weekly-review', weeklyReview);
router.post('/study-plan',    studyPlan);
router.get('/smart-reminder', smartReminder);

export default router;
