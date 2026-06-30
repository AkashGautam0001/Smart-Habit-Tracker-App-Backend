import { Router } from 'express';
import { requireAuth } from '../middleware/auth';
import { requirePro } from '../middleware/planGate';
import {
  getProjects,
  createProject,
  updateProject,
  deleteProject,
  getProjectTasks,
} from '../controllers/projectsController';

const router = Router();

router.use(requireAuth, requirePro);

router.get('/',             getProjects);
router.post('/',            createProject);
router.put('/:id',          updateProject);
router.delete('/:id',       deleteProject);
router.get('/:id/tasks',    getProjectTasks);

export default router;
