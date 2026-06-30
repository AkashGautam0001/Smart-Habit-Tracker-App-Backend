import mongoose, { Schema, Document, Types } from 'mongoose';

export interface ITask extends Document {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  projectId: Types.ObjectId | null;
  title: string;
  subject: string;
  estimatedPomodoros: number;
  completedPomodoros: number;
  isCompleted: boolean;
  completedAt: Date | null;
  date: string;           // YYYY-MM-DD
  order: number;
  createdAt: Date;
  updatedAt: Date;
}

const TaskSchema = new Schema<ITask>(
  {
    userId:              { type: Schema.Types.ObjectId, ref: 'User',    required: true, index: true },
    projectId:           { type: Schema.Types.ObjectId, ref: 'Project', default: null },
    title:               { type: String, required: true, trim: true, maxlength: 200 },
    subject:             { type: String, default: '' },
    estimatedPomodoros:  { type: Number, default: 1, min: 0 },
    completedPomodoros:  { type: Number, default: 0, min: 0 },
    isCompleted:         { type: Boolean, default: false },
    completedAt:         { type: Date, default: null },
    date:                { type: String, required: true },
    order:               { type: Number, default: 0 },
  },
  { timestamps: true },
);

TaskSchema.index({ userId: 1, date: 1 });

export const Task = mongoose.model<ITask>('Task', TaskSchema);
