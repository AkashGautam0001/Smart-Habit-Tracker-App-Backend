import { Router } from 'express';
import { requireAuth } from '../middleware/auth';
import { requirePro } from '../middleware/planGate';
import {
  getGoals,
  createGoal,
  updateGoal,
  deleteGoal,
  toggleMilestone,
  addMilestone,
} from '../controllers/goalsController';

const router = Router();

router.use(requireAuth, requirePro);

router.get('/',                                  getGoals);
router.post('/',                                 createGoal);
router.put('/:id',                               updateGoal);
router.delete('/:id',                            deleteGoal);
router.patch('/:id/milestones/:milestoneId',     toggleMilestone);
router.post('/:id/milestones',                   addMilestone);

export default router;
