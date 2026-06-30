import { Response, NextFunction } from 'express';
import { AuthRequest } from '../middleware/auth';
import { Habit } from '../models/Habit';
import { HabitLog } from '../models/HabitLog';
import { createError } from '../middleware/errorHandler';
import { getCurrentStreak, getLongestStreak } from '../services/streakService';
import { awardXP } from '../services/xpService';
import { FREE_PLAN_LIMITS } from '../config/constants';
import { Types } from 'mongoose';

function todayStr() {
  return new Date().toISOString().slice(0, 10);
}

export const getHabits = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    const userId = req.user!._id;
    const today = todayStr();

    const habits = await Habit.find({ userId, isArchived: false }).sort({ order: 1, createdAt: 1 });

    const enriched = await Promise.all(habits.map(async (habit) => {
      const [todayLog, currentStreak, longestStreak] = await Promise.all([
        HabitLog.findOne({ habitId: habit._id, date: today }).lean(),
        getCurrentStreak(habit._id as Types.ObjectId),
        getLongestStreak(habit._id as Types.ObjectId),
      ]);

      return {
        ...habit.toObject(),
        todayLog: todayLog ?? null,
        currentStreak,
        longestStreak,
      };
    }));

    res.json({ success: true, data: { habits: enriched } });
  } catch (err) {
    next(err);
  }
};

export const createHabit = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    const userId = req.user!._id;

    // Free plan limit check
    if (req.user!.plan === 'free') {
      const count = await Habit.countDocuments({ userId, isArchived: false });
      if (count >= FREE_PLAN_LIMITS.maxHabits) {
        throw createError(`Free plan allows up to ${FREE_PLAN_LIMITS.maxHabits} habits`, 403, 'HABIT_LIMIT_REACHED');
      }
    }

    const { title, description, category, color, icon, targetType, targetValue, frequency } = req.body;
    if (!title?.trim()) throw createError('Title is required', 400, 'VALIDATION_ERROR');

    const count = await Habit.countDocuments({ userId, isArchived: false });
    const habit = await Habit.create({
      userId,
      title: title.trim(),
      description: description?.trim() ?? '',
      category: category ?? 'other',
      color: color ?? '#6366f1',
      icon: icon ?? 'Star',
      targetType: targetType ?? 'yes_no',
      targetValue: targetValue ?? 1,
      frequency: frequency ?? { type: 'daily', days: [0, 1, 2, 3, 4, 5, 6] },
      order: count,
    });

    res.status(201).json({ success: true, data: { habit } });
  } catch (err) {
    next(err);
  }
};

export const updateHabit = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    const habit = await Habit.findOne({ _id: req.params.id, userId: req.user!._id });
    if (!habit) throw createError('Habit not found', 404, 'NOT_FOUND');

    const allowed = ['title', 'description', 'category', 'color', 'icon', 'targetType', 'targetValue', 'frequency', 'order'];
    allowed.forEach((key) => {
      if (req.body[key] !== undefined) (habit as unknown as Record<string, unknown>)[key] = req.body[key];
    });

    await habit.save();
    res.json({ success: true, data: { habit } });
  } catch (err) {
    next(err);
  }
};

export const archiveHabit = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    const habit = await Habit.findOne({ _id: req.params.id, userId: req.user!._id });
    if (!habit) throw createError('Habit not found', 404, 'NOT_FOUND');

    habit.isArchived = true;
    await habit.save();
    res.json({ success: true, data: null });
  } catch (err) {
    next(err);
  }
};

export const logHabit = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    const userId = req.user!._id;
    const habitId = new Types.ObjectId(req.params.id as string);

    const habit = await Habit.findOne({ _id: habitId, userId });
    if (!habit) throw createError('Habit not found', 404, 'NOT_FOUND');

    const { date = todayStr(), completed, value = 1, note = '' } = req.body;
    if (typeof completed !== 'boolean') throw createError('completed (boolean) is required', 400, 'VALIDATION_ERROR');

    const log = await HabitLog.findOneAndUpdate(
      { habitId, date },
      { habitId, userId, date, completed, value, note },
      { upsert: true, new: true },
    );

    let xpResult = { xp: req.user!.xp, level: req.user!.level, leveledUp: false, newAchievements: [] as string[] };
    if (completed) {
      const streak = await getCurrentStreak(habitId);
      xpResult = await awardXP(userId as Types.ObjectId, 'habitCompleted', { streak });
    }

    res.json({ success: true, data: { log, ...xpResult } });
  } catch (err) {
    next(err);
  }
};

export const getHabitLogs = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    const habit = await Habit.findOne({ _id: req.params.id, userId: req.user!._id });
    if (!habit) throw createError('Habit not found', 404, 'NOT_FOUND');

    const { from, to, page = 1, limit = 30 } = req.query as Record<string, string>;
    const filter: Record<string, unknown> = { habitId: habit._id };
    if (from) filter.date = { $gte: from };
    if (to) filter.date = { ...(filter.date as object), $lte: to };

    const skip = (Number(page) - 1) * Number(limit);
    const logs = await HabitLog.find(filter).sort({ date: -1 }).skip(skip).limit(Number(limit)).lean();

    res.json({ success: true, data: { logs } });
  } catch (err) {
    next(err);
  }
};

export const reorderHabits = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { ids } = req.body as { ids: string[] };
    if (!Array.isArray(ids)) throw createError('ids array required', 400, 'VALIDATION_ERROR');

    await Promise.all(ids.map((id, i) =>
      Habit.updateOne({ _id: id, userId: req.user!._id }, { order: i }),
    ));

    res.json({ success: true, data: null });
  } catch (err) {
    next(err);
  }
};
