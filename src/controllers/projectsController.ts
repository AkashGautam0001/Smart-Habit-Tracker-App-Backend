import { Response, NextFunction } from 'express';
import { Types } from 'mongoose';
import { AuthRequest } from '../middleware/auth';
import { Project } from '../models/Project';
import { Task } from '../models/Task';
import { createError } from '../middleware/errorHandler';

export const getProjects = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    const userId = req.user!._id as Types.ObjectId;

    const [projects, taskCounts] = await Promise.all([
      Project.find({ userId, isArchived: false }).sort({ order: 1, createdAt: -1 }),
      Task.aggregate([
        { $match: { userId, projectId: { $ne: null } } },
        {
          $group: {
            _id: '$projectId',
            total:     { $sum: 1 },
            completed: { $sum: { $cond: ['$isCompleted', 1, 0] } },
          },
        },
      ]) as Promise<{ _id: Types.ObjectId; total: number; completed: number }[]>,
    ]);

    const countMap: Record<string, { total: number; completed: number }> = {};
    (await taskCounts).forEach((c) => { countMap[c._id.toString()] = c; });

    const result = projects.map((p) => ({
      ...p.toObject(),
      taskCount:     countMap[p._id.toString()]?.total     ?? 0,
      completedCount: countMap[p._id.toString()]?.completed ?? 0,
    }));

    res.json({ success: true, data: { projects: result } });
  } catch (err) { next(err); }
};

export const createProject = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { title, description = '', color = '#6366f1', icon = 'FolderOpen' } =
      req.body as { title: string; description?: string; color?: string; icon?: string };

    if (!title?.trim()) {
      res.status(400).json({ success: false, error: { code: 'VALIDATION_ERROR', message: 'Title is required' } });
      return;
    }

    const count = await Project.countDocuments({ userId: req.user!._id, isArchived: false });
    const project = await Project.create({
      userId: req.user!._id,
      title: title.trim(),
      description,
      color,
      icon,
      order: count,
    });

    res.status(201).json({ success: true, data: { project: { ...project.toObject(), taskCount: 0, completedCount: 0 } } });
  } catch (err) { next(err); }
};

export const updateProject = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    const project = await Project.findOne({ _id: req.params.id, userId: req.user!._id });
    if (!project) throw createError('Project not found', 404, 'NOT_FOUND');

    const allowed = ['title', 'description', 'color', 'icon', 'order'] as const;
    allowed.forEach((key) => {
      if (req.body[key] !== undefined) (project as unknown as Record<string, unknown>)[key] = req.body[key];
    });
    await project.save();

    res.json({ success: true, data: { project } });
  } catch (err) { next(err); }
};

export const deleteProject = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    const project = await Project.findOneAndUpdate(
      { _id: req.params.id, userId: req.user!._id },
      { $set: { isArchived: true } },
      { new: true },
    );
    if (!project) throw createError('Project not found', 404, 'NOT_FOUND');

    // Detach tasks from this project
    await Task.updateMany({ projectId: req.params.id, userId: req.user!._id }, { $set: { projectId: null } });

    res.json({ success: true, data: null });
  } catch (err) { next(err); }
};

export const getProjectTasks = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    const project = await Project.findOne({ _id: req.params.id, userId: req.user!._id });
    if (!project) throw createError('Project not found', 404, 'NOT_FOUND');

    const tasks = await Task.find({ projectId: req.params.id, userId: req.user!._id })
      .sort({ isCompleted: 1, date: -1, order: 1 });

    res.json({ success: true, data: { project, tasks } });
  } catch (err) { next(err); }
};
