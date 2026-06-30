import { Router } from 'express';
import { requireAuth } from '../middleware/auth';
import { startSession, endSession, getSessions, getToday } from '../controllers/pomodoroController';

const router = Router();

router.use(requireAuth);

router.post('/sessions',      startSession);
router.patch('/sessions/:id', endSession);
router.get('/sessions',       getSessions);
router.get('/today',          getToday);

export default router;
