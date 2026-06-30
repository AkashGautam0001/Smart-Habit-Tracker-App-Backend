import { Router } from 'express';
import { requireAuth } from '../middleware/auth';
import {
  getHabits,
  createHabit,
  updateHabit,
  archiveHabit,
  logHabit,
  getHabitLogs,
  reorderHabits,
} from '../controllers/habitsController';

const router = Router();

router.use(requireAuth);

router.get('/',            getHabits);
router.post('/',           createHabit);
router.patch('/reorder',   reorderHabits);
router.put('/:id',         updateHabit);
router.delete('/:id',      archiveHabit);
router.post('/:id/log',    logHabit);
router.get('/:id/logs',    getHabitLogs);

export default router;
