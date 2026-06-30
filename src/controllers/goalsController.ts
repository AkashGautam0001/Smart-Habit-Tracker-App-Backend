import { Response, NextFunction } from 'express';
import { AuthRequest } from '../middleware/auth';
import { Goal, IMilestone } from '../models/Goal';
import { createError } from '../middleware/errorHandler';

function calcProgress(milestones: IMilestone[]): number {
  if (milestones.length === 0) return 0;
  const done = milestones.filter((m) => m.isCompleted).length;
  return Math.round((done / milestones.length) * 100);
}

export const getGoals = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    const goals = await Goal.find({ userId: req.user!._id }).sort({ isCompleted: 1, createdAt: -1 });
    res.json({ success: true, data: { goals } });
  } catch (err) { next(err); }
};

export const createGoal = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { title, description = '', color = '#6366f1', targetDate, subjects = [], milestones = [] } =
      req.body as {
        title: string; description?: string; color?: string;
        targetDate?: string; subjects?: string[];
        milestones?: { title: string; dueDate?: string }[];
      };

    if (!title?.trim()) {
      res.status(400).json({ success: false, error: { code: 'VALIDATION_ERROR', message: 'Title is required' } });
      return;
    }

    const goal = await Goal.create({
      userId: req.user!._id,
      title: title.trim(),
      description,
      color,
      targetDate: targetDate ? new Date(targetDate) : undefined,
      subjects,
      milestones: milestones
        .filter((m) => m.title?.trim())
        .map((m) => ({ title: m.title.trim(), isCompleted: false, dueDate: m.dueDate ? new Date(m.dueDate) : undefined })),
    });

    res.status(201).json({ success: true, data: { goal } });
  } catch (err) { next(err); }
};

export const updateGoal = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    const goal = await Goal.findOne({ _id: req.params.id, userId: req.user!._id });
    if (!goal) throw createError('Goal not found', 404, 'NOT_FOUND');

    const allowed = ['title', 'description', 'color', 'subjects'] as const;
    allowed.forEach((key) => {
      if (req.body[key] !== undefined) (goal as unknown as Record<string, unknown>)[key] = req.body[key];
    });
    if (req.body.targetDate !== undefined) {
      goal.targetDate = req.body.targetDate ? new Date(req.body.targetDate) : undefined;
    }

    await goal.save();
    res.json({ success: true, data: { goal } });
  } catch (err) { next(err); }
};

export const deleteGoal = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    const goal = await Goal.findOneAndDelete({ _id: req.params.id, userId: req.user!._id });
    if (!goal) throw createError('Goal not found', 404, 'NOT_FOUND');
    res.json({ success: true, data: null });
  } catch (err) { next(err); }
};

export const toggleMilestone = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    const goal = await Goal.findOne({ _id: req.params.id, userId: req.user!._id });
    if (!goal) throw createError('Goal not found', 404, 'NOT_FOUND');

    const milestone = goal.milestones.find((m) => m._id.toString() === req.params.milestoneId);
    if (!milestone) throw createError('Milestone not found', 404, 'NOT_FOUND');

    milestone.isCompleted = !milestone.isCompleted;
    goal.progress = calcProgress(goal.milestones as IMilestone[]);
    goal.isCompleted = goal.milestones.length > 0 && goal.progress === 100;

    await goal.save();
    res.json({ success: true, data: { goal } });
  } catch (err) { next(err); }
};

export const addMilestone = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    const goal = await Goal.findOne({ _id: req.params.id, userId: req.user!._id });
    if (!goal) throw createError('Goal not found', 404, 'NOT_FOUND');

    const { title, dueDate } = req.body as { title: string; dueDate?: string };
    if (!title?.trim()) {
      res.status(400).json({ success: false, error: { code: 'VALIDATION_ERROR', message: 'Milestone title required' } });
      return;
    }

    goal.milestones.push({ title: title.trim(), isCompleted: false, dueDate: dueDate ? new Date(dueDate) : undefined } as IMilestone);
    goal.progress = calcProgress(goal.milestones as IMilestone[]);
    await goal.save();
    res.json({ success: true, data: { goal } });
  } catch (err) { next(err); }
};
