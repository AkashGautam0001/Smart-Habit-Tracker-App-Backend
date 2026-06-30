import mongoose, { Document, Schema } from 'mongoose';

export interface IJournal extends Document {
  userId: mongoose.Types.ObjectId;
  date: string;
  content: string;
  mood: 1 | 2 | 3 | 4 | 5 | null;
  wordCount: number;
  createdAt: Date;
  updatedAt: Date;
}

const JournalSchema = new Schema<IJournal>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    date:   { type: String, required: true },
    content:   { type: String, default: '' },
    mood:      { type: Number, enum: [1, 2, 3, 4, 5, null], default: null },
    wordCount: { type: Number, default: 0 },
  },
  { timestamps: true },
);

JournalSchema.index({ userId: 1, date: 1 }, { unique: true });

export const Journal = mongoose.model<IJournal>('Journal', JournalSchema);
