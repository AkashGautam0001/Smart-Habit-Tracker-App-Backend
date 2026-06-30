import { Router } from 'express';
import { requireAuth } from '../middleware/auth';
import { getAchievements, getProfile, updateProfile, updateSettings } from '../controllers/usersController';

const router = Router();
router.use(requireAuth);

router.get('/achievements', getAchievements);
router.get('/profile',       getProfile);
router.put('/profile',       updateProfile);
router.put('/settings',      updateSettings);

export default router;
