import mongoose, { Schema, Document, Types } from 'mongoose';

export interface IMilestone {
  _id: Types.ObjectId;
  title: string;
  isCompleted: boolean;
  dueDate?: Date;
}

export interface IGoal extends Document {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  title: string;
  description: string;
  targetDate?: Date;
  progress: number;       // 0–100, auto-computed from milestones
  milestones: IMilestone[];
  subjects: string[];
  isCompleted: boolean;
  color: string;
  createdAt: Date;
  updatedAt: Date;
}

const MilestoneSchema = new Schema<IMilestone>(
  {
    title:       { type: String, required: true, trim: true, maxlength: 200 },
    isCompleted: { type: Boolean, default: false },
    dueDate:     { type: Date },
  },
  { _id: true },
);

const GoalSchema = new Schema<IGoal>(
  {
    userId:      { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    title:       { type: String, required: true, trim: true, maxlength: 200 },
    description: { type: String, default: '', maxlength: 1000 },
    targetDate:  { type: Date },
    progress:    { type: Number, default: 0, min: 0, max: 100 },
    milestones:  [MilestoneSchema],
    subjects:    [{ type: String }],
    isCompleted: { type: Boolean, default: false },
    color:       { type: String, default: '#6366f1' },
  },
  { timestamps: true },
);

export const Goal = mongoose.model<IGoal>('Goal', GoalSchema);
