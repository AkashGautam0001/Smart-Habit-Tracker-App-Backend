import { Response, NextFunction } from 'express';
import { AuthRequest } from '../middleware/auth';
import { User } from '../models/User';
import { ACHIEVEMENTS } from '../config/achievements';

const ALLOWED_SETTINGS = [
  'pomodoroFocusMin','shortBreakMin','longBreakMin','sessionsUntilLongBreak',
  'autoStartBreaks','autoStartNextFocus','tickSound','alarmSound',
  'accentColor','fontSize','sidebarCollapsed','clockFormat',
  'notificationsEnabled','dailyReminderTime','weeklyReportEnabled',
  'dailyGoalHours','dailyHabitGoal','theme','subjects',
] as const;

export const getProfile = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    const user = await User.findById(req.user!._id).select('-password').lean();
    res.json({ success: true, data: { user } });
  } catch (err) { next(err); }
};

export const updateProfile = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { name, timezone } = req.body as { name?: string; timezone?: string };
    const updates: Record<string, unknown> = {};
    if (name?.trim())     updates.name = name.trim();
    if (timezone?.trim()) updates.timezone = timezone.trim();

    const user = await User.findByIdAndUpdate(req.user!._id, { $set: updates }, { new: true }).select('-password');
    res.json({ success: true, data: { user } });
  } catch (err) { next(err); }
};

export const updateSettings = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    const updates: Record<string, unknown> = {};
    for (const key of ALLOWED_SETTINGS) {
      if (req.body[key] !== undefined) updates[`settings.${key}`] = req.body[key];
    }
    const user = await User.findByIdAndUpdate(req.user!._id, { $set: updates }, { new: true }).select('-password');
    res.json({ success: true, data: { user } });
  } catch (err) { next(err); }
};

export const getAchievements = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    const user = await User.findById(req.user!._id).select('achievements').lean();
    const unlockedMap: Record<string, Date> = {};
    (user?.achievements ?? []).forEach((a: { id: string; unlockedAt: Date }) => {
      unlockedMap[a.id] = a.unlockedAt;
    });

    const achievements = ACHIEVEMENTS.map((def) => ({
      ...def,
      unlockedAt: unlockedMap[def.id] ?? null,
      isUnlocked: !!unlockedMap[def.id],
    }));

    const unlockedCount = achievements.filter((a) => a.isUnlocked).length;
    res.json({ success: true, data: { achievements, unlockedCount, total: ACHIEVEMENTS.length } });
  } catch (err) {
    next(err);
  }
};
