import { Response, NextFunction } from 'express';
import { Types } from 'mongoose';
import { AuthRequest } from '../middleware/auth';
import { Habit } from '../models/Habit';
import { HabitLog } from '../models/HabitLog';
import { PomodoroSession } from '../models/PomodoroSession';
import { Task } from '../models/Task';

function esc(v: string | number | boolean | undefined | null): string {
  const s = String(v ?? '');
  return s.includes(',') || s.includes('"') || s.includes('\n')
    ? `"${s.replace(/"/g, '""')}"`
    : s;
}

function row(...cols: (string | number | boolean | undefined | null)[]): string {
  return cols.map(esc).join(',');
}

function dateRange(from?: string, to?: string) {
  const fromDate = from ? new Date(from + 'T00:00:00') : new Date(Date.now() - 90 * 86400000);
  const toDate   = to   ? new Date(to   + 'T23:59:59') : new Date();
  return { fromDate, toDate };
}

export const exportHabits = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    const userId = req.user!._id as Types.ObjectId;
    const { fromDate, toDate } = dateRange(req.query.from as string, req.query.to as string);

    const [habits, logs] = await Promise.all([
      Habit.find({ userId, isArchived: false }).sort({ order: 1 }),
      HabitLog.find({ userId, date: {
        $gte: fromDate.toISOString().slice(0, 10),
        $lte: toDate.toISOString().slice(0, 10),
      }}),
    ]);

    const logMap = new Map<string, boolean>();
    logs.forEach((l) => logMap.set(`${l.habitId}-${l.date}`, l.completed));

    const lines: string[] = [row('Date', 'Habit', 'Category', 'Completed', 'Value', 'Note')];

    // Generate every date in range
    const cur = new Date(fromDate);
    while (cur <= toDate) {
      const dateStr = cur.toISOString().slice(0, 10);
      for (const h of habits) {
        const log = logs.find((l) => l.habitId.toString() === h._id.toString() && l.date === dateStr);
        if (log) {
          lines.push(row(dateStr, h.title, h.category, log.completed ? 'Yes' : 'No', log.value, log.note));
        }
      }
      cur.setDate(cur.getDate() + 1);
    }

    const filename = `habits-${fromDate.toISOString().slice(0, 10)}-to-${toDate.toISOString().slice(0, 10)}.csv`;
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(lines.join('\r\n'));
  } catch (err) { next(err); }
};

export const exportSessions = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    const userId = req.user!._id as Types.ObjectId;
    const { fromDate, toDate } = dateRange(req.query.from as string, req.query.to as string);

    const sessions = await PomodoroSession.find({
      userId,
      startTime: { $gte: fromDate, $lte: toDate },
      type: 'focus',
    }).sort({ startTime: 1 });

    const lines: string[] = [row('Date', 'Start Time', 'End Time', 'Subject', 'Duration (min)', 'Completed')];

    for (const s of sessions) {
      lines.push(row(
        s.startTime.toISOString().slice(0, 10),
        s.startTime.toISOString().slice(11, 19),
        s.endTime ? s.endTime.toISOString().slice(11, 19) : '',
        s.subject,
        s.duration ?? '',
        s.wasCompleted ? 'Yes' : 'No',
      ));
    }

    const filename = `sessions-${fromDate.toISOString().slice(0, 10)}-to-${toDate.toISOString().slice(0, 10)}.csv`;
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(lines.join('\r\n'));
  } catch (err) { next(err); }
};

export const exportTasks = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    const userId = req.user!._id as Types.ObjectId;
    const { fromDate, toDate } = dateRange(req.query.from as string, req.query.to as string);

    const fromStr = fromDate.toISOString().slice(0, 10);
    const toStr   = toDate.toISOString().slice(0, 10);

    const tasks = await Task.find({
      userId,
      date: { $gte: fromStr, $lte: toStr },
    }).sort({ date: 1, order: 1 });

    const lines: string[] = [row('Date', 'Title', 'Subject', 'Completed', 'Estimated Pomodoros', 'Completed Pomodoros', 'Completed At')];

    for (const t of tasks) {
      lines.push(row(
        t.date,
        t.title,
        t.subject,
        t.isCompleted ? 'Yes' : 'No',
        t.estimatedPomodoros,
        t.completedPomodoros,
        t.completedAt ? t.completedAt.toISOString() : '',
      ));
    }

    const filename = `tasks-${fromStr}-to-${toStr}.csv`;
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(lines.join('\r\n'));
  } catch (err) { next(err); }
};
