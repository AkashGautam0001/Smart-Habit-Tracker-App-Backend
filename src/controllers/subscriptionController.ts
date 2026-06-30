import { Response, NextFunction } from 'express';
import crypto from 'crypto';
import Razorpay from 'razorpay';
import { AuthRequest } from '../middleware/auth';
import { User } from '../models/User';
import { Subscription } from '../models/Subscription';
import { createError } from '../middleware/errorHandler';
import { env } from '../config/env';

const PRICES: Record<string, number> = { monthly: 14900, yearly: 149900 }; // paise

function getRazorpay(): Razorpay {
  if (!env.RAZORPAY_KEY_ID || !env.RAZORPAY_KEY_SECRET) {
    throw createError('Payment gateway not configured', 503, 'NOT_CONFIGURED');
  }
  return new Razorpay({ key_id: env.RAZORPAY_KEY_ID, key_secret: env.RAZORPAY_KEY_SECRET });
}

function addDays(d: Date, days: number): Date {
  const r = new Date(d);
  r.setDate(r.getDate() + days);
  return r;
}

export const createOrder = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { billingCycle = 'monthly' } = req.body as { billingCycle?: 'monthly' | 'yearly' };
    const amount = PRICES[billingCycle];
    if (!amount) {
      res.status(400).json({ success: false, error: { code: 'BAD_REQUEST', message: 'Invalid billingCycle' } });
      return;
    }

    const rp = getRazorpay();
    const order = await rp.orders.create({ amount, currency: 'INR', receipt: `rcpt_${Date.now()}` });

    res.json({
      success: true,
      data: {
        orderId: order.id,
        amount: order.amount,
        currency: order.currency,
        keyId: env.RAZORPAY_KEY_ID,
        billingCycle,
      },
    });
  } catch (err) {
    next(err);
  }
};

export const verifyPayment = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { razorpayOrderId, razorpayPaymentId, razorpaySignature, billingCycle = 'monthly' } =
      req.body as { razorpayOrderId: string; razorpayPaymentId: string; razorpaySignature: string; billingCycle?: string };

    if (!env.RAZORPAY_KEY_SECRET) {
      res.status(503).json({ success: false, error: { code: 'NOT_CONFIGURED', message: 'Payment gateway not configured' } });
      return;
    }

    const expectedSig = crypto
      .createHmac('sha256', env.RAZORPAY_KEY_SECRET)
      .update(`${razorpayOrderId}|${razorpayPaymentId}`)
      .digest('hex');

    if (expectedSig !== razorpaySignature) {
      res.status(400).json({ success: false, error: { code: 'INVALID_SIGNATURE', message: 'Payment verification failed' } });
      return;
    }

    const now = new Date();
    const days = billingCycle === 'yearly' ? 366 : 31;
    const endDate = addDays(now, days);
    const amount = PRICES[billingCycle] ?? PRICES.monthly;

    const normalizedCycle: 'monthly' | 'yearly' = billingCycle === 'yearly' ? 'yearly' : 'monthly';

    const [user] = await Promise.all([
      User.findByIdAndUpdate(
        req.user!._id,
        { $set: { plan: 'pro', planExpiresAt: endDate } },
        { new: true },
      ).select('-password'),
      Subscription.create({
        userId:  req.user!._id,
        plan: 'pro',
        status: 'active',
        billingCycle: normalizedCycle,
        amount,
        currency: 'INR',
        razorpayOrderId,
        razorpayPaymentId,
        startDate: now,
        endDate,
      }),
    ]);

    res.json({ success: true, data: { user } });
  } catch (err) {
    next(err);
  }
};

export const getStatus = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    const userId = req.user!._id;
    const sub = await Subscription.findOne({ userId }).sort({ createdAt: -1 }).lean();

    res.json({
      success: true,
      data: {
        plan: req.user!.plan,
        planExpiresAt: req.user!.planExpiresAt ?? null,
        subscription: sub ?? null,
      },
    });
  } catch (err) {
    next(err);
  }
};

export const cancelSubscription = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    const userId = req.user!._id;
    await Subscription.findOneAndUpdate({ userId, status: 'active' }, { $set: { status: 'cancelled' } });
    res.json({ success: true, data: { message: 'Subscription cancelled. Pro access continues until expiry.' } });
  } catch (err) {
    next(err);
  }
};

export const handleWebhook = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;
    if (webhookSecret) {
      const sig = req.headers['x-razorpay-signature'] as string;
      const body = JSON.stringify(req.body);
      const expected = crypto.createHmac('sha256', webhookSecret).update(body).digest('hex');
      if (sig !== expected) {
        res.status(400).json({ success: false });
        return;
      }
    }

    const { event, payload } = req.body as { event: string; payload: Record<string, unknown> };

    if (event === 'payment.captured') {
      const paymentEntity = (payload as { payment?: { entity?: { order_id?: string } } }).payment?.entity;
      if (paymentEntity?.order_id) {
        await Subscription.findOneAndUpdate(
          { razorpayOrderId: paymentEntity.order_id },
          { $set: { status: 'active' } },
        );
      }
    }

    res.json({ success: true });
  } catch (err) {
    next(err);
  }
};
