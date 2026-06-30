import { Router } from 'express';
import { requireAuth } from '../middleware/auth';
import { getEntry, upsertEntry, listEntries } from '../controllers/journalController';

const router = Router();
router.use(requireAuth);

router.get('/',        getEntry);
router.put('/',        upsertEntry);
router.get('/history', listEntries);

export default router;
