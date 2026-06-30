import mongoose, { Schema, Document, Types } from "mongoose";

export interface IPomodoroSession extends Document {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  taskId: Types.ObjectId | null;
  startTime: Date;
  endTime: Date | null;
  duration: number | null; // minutes
  type: "focus" | "short_break" | "long_break";
  subject: string;
  wasCompleted: boolean;
  createdAt: Date;
}

const PomodoroSessionSchema = new Schema<IPomodoroSession>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    taskId: { type: Schema.Types.ObjectId, ref: "Task", default: null },
    startTime: { type: Date, required: true },
    endTime: { type: Date, default: null },
    duration: { type: Number, default: null },
    type: { type: String, enum: ["focus", "short_break", "long_break"], required: true },
    subject: { type: String, default: "" },
    wasCompleted: { type: Boolean, default: false },
  },
  { timestamps: true },
);

PomodoroSessionSchema.index({ userId: 1, startTime: -1 });

export const PomodoroSession = mongoose.model<IPomodoroSession>("PomodoroSession", PomodoroSessionSchema);
