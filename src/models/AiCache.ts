import mongoose, { Schema, Document, Types } from 'mongoose';

export interface IAiCache extends Document {
  userId:    Types.ObjectId;
  type:      'daily_review' | 'weekly_review' | 'reminder';
  key:       string;
  content:   string;
  expiresAt: Date;
  createdAt: Date;
}

const AiCacheSchema = new Schema<IAiCache>({
  userId:    { type: Schema.Types.ObjectId, ref: 'User', required: true },
  type:      { type: String, required: true },
  key:       { type: String, required: true },
  content:   { type: String, required: true },
  expiresAt: { type: Date, required: true },
  createdAt: { type: Date, default: Date.now },
});

AiCacheSchema.index({ userId: 1, type: 1, key: 1 }, { unique: true });
AiCacheSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const AiCache = mongoose.model<IAiCache>('AiCache', AiCacheSchema);
