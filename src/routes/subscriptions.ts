import { Router } from 'express';
import { requireAuth } from '../middleware/auth';
import {
  createOrder,
  verifyPayment,
  getStatus,
  cancelSubscription,
  handleWebhook,
} from '../controllers/subscriptionController';

const router = Router();

// Webhook — raw body, no auth
router.post('/webhook', handleWebhook);

// Authenticated routes
router.use(requireAuth);
router.post('/create-order',    createOrder);
router.post('/verify-payment',  verifyPayment);
router.get('/status',           getStatus);
router.post('/cancel',          cancelSubscription);

export default router;
