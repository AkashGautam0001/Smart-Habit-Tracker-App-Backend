import mongoose, { Schema, Document, Types } from 'mongoose';

export interface IProject extends Document {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  title: string;
  description: string;
  color: string;
  icon: string;
  isArchived: boolean;
  order: number;
  createdAt: Date;
  updatedAt: Date;
}

const ProjectSchema = new Schema<IProject>(
  {
    userId:      { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    title:       { type: String, required: true, trim: true, maxlength: 100 },
    description: { type: String, default: '', maxlength: 500 },
    color:       { type: String, default: '#6366f1' },
    icon:        { type: String, default: 'FolderOpen' },
    isArchived:  { type: Boolean, default: false },
    order:       { type: Number, default: 0 },
  },
  { timestamps: true },
);

export const Project = mongoose.model<IProject>('Project', ProjectSchema);
