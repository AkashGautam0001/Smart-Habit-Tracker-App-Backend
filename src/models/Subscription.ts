import mongoose, { Document, Schema } from 'mongoose';

export interface ISubscription extends Document {
  userId: mongoose.Types.ObjectId;
  plan: 'pro';
  status: 'active' | 'cancelled' | 'expired';
  billingCycle: 'monthly' | 'yearly';
  amount: number;
  currency: string;
  razorpayOrderId: string;
  razorpayPaymentId: string;
  startDate: Date;
  endDate: Date;
  createdAt: Date;
  updatedAt: Date;
}

const SubscriptionSchema = new Schema<ISubscription>(
  {
    userId:             { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    plan:               { type: String, enum: ['pro'], default: 'pro' },
    status:             { type: String, enum: ['active', 'cancelled', 'expired'], default: 'active' },
    billingCycle:       { type: String, enum: ['monthly', 'yearly'], required: true },
    amount:             { type: Number, required: true },
    currency:           { type: String, default: 'INR' },
    razorpayOrderId:    { type: String, required: true },
    razorpayPaymentId:  { type: String, required: true },
    startDate:          { type: Date, required: true },
    endDate:            { type: Date, required: true },
  },
  { timestamps: true },
);

export const Subscription = mongoose.model<ISubscription>('Subscription', SubscriptionSchema);
