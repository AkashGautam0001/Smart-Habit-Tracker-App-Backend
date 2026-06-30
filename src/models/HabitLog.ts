import mongoose, { Schema, Document, Types } from 'mongoose';

export interface IHabitLog extends Document {
  _id: Types.ObjectId;
  habitId: Types.ObjectId;
  userId: Types.ObjectId;
  date: string;         // YYYY-MM-DD
  value: number;
  completed: boolean;
  note: string;
  createdAt: Date;
}

const HabitLogSchema = new Schema<IHabitLog>(
  {
    habitId:   { type: Schema.Types.ObjectId, ref: 'Habit', required: true },
    userId:    { type: Schema.Types.ObjectId, ref: 'User',  required: true },
    date:      { type: String, required: true },
    value:     { type: Number, default: 1 },
    completed: { type: Boolean, default: false },
    note:      { type: String, default: '', maxlength: 1000 },
  },
  { timestamps: true },
);

HabitLogSchema.index({ habitId: 1, date: 1 }, { unique: true });
HabitLogSchema.index({ userId: 1, date: 1 });

export const HabitLog = mongoose.model<IHabitLog>('HabitLog', HabitLogSchema);
