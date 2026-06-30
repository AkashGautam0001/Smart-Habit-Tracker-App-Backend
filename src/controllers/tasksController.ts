import { Response, NextFunction } from 'express';
import { AuthRequest } from '../middleware/auth';
import { Task } from '../models/Task';
import { createError } from '../middleware/errorHandler';
import { awardXP } from '../services/xpService';
import { Types } from 'mongoose';

function todayStr() {
  return new Date().toISOString().slice(0, 10);
}

export const getTasks = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    const projectId = req.query.projectId as string | undefined;
    const filter: Record<string, unknown> = { userId: req.user!._id };

    if (projectId) {
      filter.projectId = projectId;
    } else {
      filter.date = (req.query.date as string) || todayStr();
    }

    const tasks = await Task.find(filter).sort({ isCompleted: 1, order: 1, createdAt: 1 });
    res.json({ success: true, data: { tasks } });
  } catch (err) {
    next(err);
  }
};

export const createTask = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { title, subject = '', estimatedPomodoros = 1, date, projectId = null } = req.body;
    if (!title?.trim()) throw createError('Title is required', 400, 'VALIDATION_ERROR');

    const taskDate = date || todayStr();
    const count = await Task.countDocuments({ userId: req.user!._id, date: taskDate });

    const task = await Task.create({
      userId: req.user!._id,
      title: title.trim(),
      subject,
      estimatedPomodoros,
      date: taskDate,
      order: count,
      projectId: projectId || null,
    });

    res.status(201).json({ success: true, data: { task } });
  } catch (err) {
    next(err);
  }
};

export const updateTask = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    const task = await Task.findOne({ _id: req.params.id, userId: req.user!._id });
    if (!task) throw createError('Task not found', 404, 'NOT_FOUND');

    const allowed = ['title', 'subject', 'estimatedPomodoros', 'order', 'date', 'projectId'];
    allowed.forEach((key) => {
      if (req.body[key] !== undefined) (task as unknown as Record<string, unknown>)[key] = req.body[key];
    });
    await task.save();

    res.json({ success: true, data: { task } });
  } catch (err) {
    next(err);
  }
};

export const completeTask = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    const task = await Task.findOne({ _id: req.params.id, userId: req.user!._id });
    if (!task) throw createError('Task not found', 404, 'NOT_FOUND');

    const wasAlreadyDone = task.isCompleted;
    task.isCompleted = !task.isCompleted;
    task.completedAt = task.isCompleted ? new Date() : null;
    await task.save();

    let xpResult = { xp: req.user!.xp, level: req.user!.level, leveledUp: false, newAchievements: [] as string[] };
    if (task.isCompleted && !wasAlreadyDone) {
      xpResult = await awardXP(req.user!._id as Types.ObjectId, 'taskCompleted');
    }

    res.json({ success: true, data: { task, ...xpResult } });
  } catch (err) {
    next(err);
  }
};

export const deleteTask = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    const task = await Task.findOneAndDelete({ _id: req.params.id, userId: req.user!._id });
    if (!task) throw createError('Task not found', 404, 'NOT_FOUND');
    res.json({ success: true, data: null });
  } catch (err) {
    next(err);
  }
};

export const reorderTasks = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { ids } = req.body as { ids: string[] };
    if (!Array.isArray(ids)) throw createError('ids array required', 400, 'VALIDATION_ERROR');
    await Promise.all(ids.map((id, i) =>
      Task.updateOne({ _id: id, userId: req.user!._id }, { order: i }),
    ));
    res.json({ success: true, data: null });
  } catch (err) {
    next(err);
  }
};
