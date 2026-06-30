import mongoose, { Schema, Document, Types } from 'mongoose';

export interface IHabit extends Document {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  title: string;
  description: string;
  category: string;
  color: string;
  icon: string;
  targetType: 'yes_no' | 'number' | 'timer';
  targetValue: number;
  frequency: { type: 'daily' | 'weekdays' | 'weekends' | 'custom'; days: number[] };
  startDate: string;
  isArchived: boolean;
  order: number;
  createdAt: Date;
  updatedAt: Date;
}

const HabitSchema = new Schema<IHabit>(
  {
    userId:      { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    title:       { type: String, required: true, trim: true, maxlength: 100 },
    description: { type: String, default: '', maxlength: 500 },
    category:    { type: String, default: 'other' },
    color:       { type: String, default: '#6366f1' },
    icon:        { type: String, default: 'Star' },
    targetType:  { type: String, enum: ['yes_no', 'number', 'timer'], default: 'yes_no' },
    targetValue: { type: Number, default: 1 },
    frequency: {
      type: { type: String, enum: ['daily', 'weekdays', 'weekends', 'custom'], default: 'daily' },
      days: { type: [Number], default: [0, 1, 2, 3, 4, 5, 6] },
    },
    startDate:  { type: String, default: () => new Date().toISOString().slice(0, 10) },
    isArchived: { type: Boolean, default: false },
    order:      { type: Number, default: 0 },
  },
  { timestamps: true },
);

export const Habit = mongoose.model<IHabit>('Habit', HabitSchema);
