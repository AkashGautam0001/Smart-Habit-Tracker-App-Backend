import { Response, NextFunction } from 'express';
import { AuthRequest } from '../middleware/auth';
import { PomodoroSession } from '../models/PomodoroSession';
import { Task } from '../models/Task';
import { createError } from '../middleware/errorHandler';
import { awardXP } from '../services/xpService';
import { Types } from 'mongoose';

function todayRange() {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const end = new Date();
  end.setHours(23, 59, 59, 999);
  return { start, end };
}

export const startSession = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { type = 'focus', taskId, subject = '' } = req.body;

    const session = await PomodoroSession.create({
      userId: req.user!._id,
      taskId: taskId ? new Types.ObjectId(taskId as string) : null,
      startTime: new Date(),
      type,
      subject,
    });

    res.status(201).json({ success: true, data: { session } });
  } catch (err) {
    next(err);
  }
};

export const endSession = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    const session = await PomodoroSession.findOne({ _id: req.params.id, userId: req.user!._id });
    if (!session) throw createError('Session not found', 404, 'NOT_FOUND');

    const endTime = new Date();
    const durationMs = endTime.getTime() - session.startTime.getTime();
    const duration = Math.round(durationMs / 60000);

    session.endTime = endTime;
    session.duration = duration;
    session.wasCompleted = req.body.wasCompleted ?? false;
    await session.save();

    let xpResult = { xp: req.user!.xp, level: req.user!.level, leveledUp: false, newAchievements: [] as string[] };
    if (session.wasCompleted && session.type === 'focus') {
      const sessionHour = session.startTime.getHours();
      xpResult = await awardXP(req.user!._id as Types.ObjectId, 'pomodoroCompleted', { sessionStartHour: sessionHour });
      if (session.taskId) {
        await Task.updateOne({ _id: session.taskId }, { $inc: { completedPomodoros: 1 } });
      }
    }

    res.json({ success: true, data: { session, ...xpResult } });
  } catch (err) {
    next(err);
  }
};

export const getSessions = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { date } = req.query as { date?: string };
    let filter: Record<string, unknown> = { userId: req.user!._id };

    if (date) {
      const day = new Date(date as string);
      const start = new Date(day); start.setHours(0, 0, 0, 0);
      const end   = new Date(day); end.setHours(23, 59, 59, 999);
      filter.startTime = { $gte: start, $lte: end };
    } else {
      // Default: today
      const { start, end } = todayRange();
      filter.startTime = { $gte: start, $lte: end };
    }

    const sessions = await PomodoroSession.find(filter).sort({ startTime: -1 }).limit(50).lean();
    res.json({ success: true, data: { sessions } });
  } catch (err) {
    next(err);
  }
};

export const getToday = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { start, end } = todayRange();

    const sessions = await PomodoroSession.find({
      userId: req.user!._id,
      startTime: { $gte: start, $lte: end },
      type: 'focus',
    }).lean();

    const completedSessions = sessions.filter((s) => s.wasCompleted);
    const totalMinutes = completedSessions.reduce((sum, s) => sum + (s.duration ?? 0), 0);

    // Subject breakdown
    const subjectMap: Record<string, number> = {};
    completedSessions.forEach((s) => {
      const key = s.subject || 'General';
      subjectMap[key] = (subjectMap[key] ?? 0) + (s.duration ?? 0);
    });
    const subjectBreakdown = Object.entries(subjectMap).map(([subject, minutes]) => ({ subject, minutes }));

    res.json({
      success: true,
      data: {
        totalMinutes,
        sessionCount: completedSessions.length,
        tomatoCount: completedSessions.length,
        subjectBreakdown,
      },
    });
  } catch (err) {
    next(err);
  }
};
