import mongoose, { Document, Schema } from 'mongoose';

export interface IUserSettings {
  pomodoroFocusMin: number;
  shortBreakMin: number;
  longBreakMin: number;
  sessionsUntilLongBreak: number;
  autoStartBreaks: boolean;
  autoStartNextFocus: boolean;
  tickSound: boolean;
  alarmSound: string;
  accentColor: string;
  fontSize: 'sm' | 'md' | 'lg';
  sidebarCollapsed: boolean;
  clockFormat: '12h' | '24h';
  notificationsEnabled: boolean;
  dailyReminderTime: string;
  weeklyReportEnabled: boolean;
  dailyGoalHours: number;
  dailyHabitGoal: number;
  theme: string;
  subjects: Array<{ id: string; label: string; color: string }>;
}

export interface IUserAchievement {
  id: string;
  unlockedAt: Date;
}

export interface IUser extends Document {
  name: string;
  email: string;
  password: string;
  avatar?: string;
  timezone: string;
  plan: 'free' | 'pro';
  planExpiresAt?: Date;
  razorpayCustomerId?: string;
  razorpaySubscriptionId?: string;
  xp: number;
  level: number;
  settings: IUserSettings;
  achievements: IUserAchievement[];
  pushTokens: string[];
  createdAt: Date;
  updatedAt: Date;
}

const UserSettingsSchema = new Schema<IUserSettings>({
  pomodoroFocusMin: { type: Number, default: 25 },
  shortBreakMin: { type: Number, default: 5 },
  longBreakMin: { type: Number, default: 15 },
  sessionsUntilLongBreak: { type: Number, default: 4 },
  autoStartBreaks: { type: Boolean, default: false },
  autoStartNextFocus: { type: Boolean, default: false },
  tickSound: { type: Boolean, default: false },
  alarmSound: { type: String, default: 'bell' },
  accentColor: { type: String, default: '#6366f1' },
  fontSize: { type: String, enum: ['sm', 'md', 'lg'], default: 'md' },
  sidebarCollapsed: { type: Boolean, default: false },
  clockFormat: { type: String, enum: ['12h', '24h'], default: '12h' },
  notificationsEnabled: { type: Boolean, default: true },
  dailyReminderTime: { type: String, default: '20:00' },
  weeklyReportEnabled: { type: Boolean, default: true },
  dailyGoalHours: { type: Number, default: 4 },
  dailyHabitGoal: { type: Number, default: 5 },
  theme: { type: String, default: 'default' },
  subjects: {
    type: [{ id: String, label: String, color: String }],
    default: [
      { id: 'dsa', label: 'DSA', color: '#6366f1' },
      { id: 'react', label: 'React', color: '#3b82f6' },
      { id: 'backend', label: 'Backend', color: '#22c55e' },
      { id: 'english', label: 'English', color: '#f59e0b' },
    ],
  },
}, { _id: false });

const UserSchema = new Schema<IUser>(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    password: { type: String, required: true },
    avatar: { type: String },
    timezone: { type: String, default: 'Asia/Kolkata' },
    plan: { type: String, enum: ['free', 'pro'], default: 'free' },
    planExpiresAt: { type: Date },
    razorpayCustomerId: { type: String },
    razorpaySubscriptionId: { type: String },
    xp: { type: Number, default: 0 },
    level: { type: Number, default: 1 },
    settings: { type: UserSettingsSchema, default: () => ({}) },
    achievements: {
      type: [{ id: { type: String }, unlockedAt: { type: Date } }],
      default: [],
    },
    pushTokens: { type: [String], default: [] },
  },
  { timestamps: true }
);

UserSchema.index({ email: 1 });

export const User = mongoose.model<IUser>('User', UserSchema);
