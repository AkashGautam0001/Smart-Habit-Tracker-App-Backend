import { Router } from 'express';
import { requireAuth } from '../middleware/auth';
import { getTasks, createTask, updateTask, completeTask, deleteTask, reorderTasks } from '../controllers/tasksController';

const router = Router();

router.use(requireAuth);

router.get('/',              getTasks);
router.post('/',             createTask);
router.patch('/reorder',     reorderTasks);
router.put('/:id',           updateTask);
router.patch('/:id/toggle',  completeTask);
router.delete('/:id',        deleteTask);

export default router;
