import { Router } from 'express';
import { requireAuth } from '../middleware/auth';
import { requirePro }  from '../middleware/planGate';
import { exportHabits, exportSessions, exportTasks } from '../controllers/exportController';

const router = Router();

router.use(requireAuth, requirePro);

router.get('/habits',   exportHabits);
router.get('/sessions', exportSessions);
router.get('/tasks',    exportTasks);

export default router;
