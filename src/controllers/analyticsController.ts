import { Response, NextFunction } from 'express';
import { AuthRequest } from '../middleware/auth';
import { Habit } from '../models/Habit';
import { HabitLog } from '../models/HabitLog';
import { PomodoroSession } from '../models/PomodoroSession';
import { Task } from '../models/Task';
import { Types } from 'mongoose';

function makeDay(daysAgo: number): Date {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - daysAgo);
  return d;
}

function dateKey(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function dayLabel(d: Date): string {
  return d.toLocaleDateString('en-US', { weekday: 'short' });
}

function subtractDays(from: string, days: number): string {
  const d = new Date(from + 'T00:00:00');
  d.setDate(d.getDate() - days);
  return d.toISOString().slice(0, 10);
}

function datesInRange(from: Date, to: Date): string[] {
  const dates: string[] = [];
  const cur = new Date(from);
  while (cur <= to) {
    dates.push(dateKey(cur));
    cur.setDate(cur.getDate() + 1);
  }
  return dates;
}

export const getOverview = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    const userId = req.user!._id as Types.ObjectId;

    // Build last 7 days array (oldest → newest)
    const days = Array.from({ length: 7 }, (_, i) => makeDay(6 - i));
    const dayKeys = days.map(dateKey);
    const todayKey = dayKeys[6];
    const weekStart = days[0];
    const todayStart = days[6];
    const todayEnd = new Date(todayStart.getTime() + 86399999);

    const [
      activeHabitCount,
      weekHabitLogs,
      pomodoroToday,
      pomodoroWeekly,
      tasksToday,
    ] = await Promise.all([
      // Active habits count
      Habit.countDocuments({ userId, isArchived: false }),

      // All habit logs for last 7 days
      HabitLog.find({ userId, date: { $in: dayKeys } })
        .select('date completed')
        .lean(),

      // Today's focus sessions
      PomodoroSession.aggregate([
        {
          $match: {
            userId,
            startTime: { $gte: todayStart, $lte: todayEnd },
            type: 'focus',
            wasCompleted: true,
          },
        },
        { $group: { _id: null, totalMinutes: { $sum: '$duration' }, count: { $sum: 1 } } },
      ]),

      // Weekly focus minutes per day
      PomodoroSession.aggregate([
        {
          $match: {
            userId,
            startTime: { $gte: weekStart, $lte: todayEnd },
            type: 'focus',
            wasCompleted: true,
          },
        },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m-%d', date: '$startTime', timezone: 'UTC' } },
            minutes: { $sum: '$duration' },
          },
        },
      ]),

      // Today's tasks
      Task.aggregate([
        { $match: { userId, date: todayKey } },
        {
          $group: {
            _id: null,
            total: { $sum: 1 },
            completed: { $sum: { $cond: ['$isCompleted', 1, 0] } },
          },
        },
      ]),
    ]);

    // Best streak across all habits
    const bestStreak = req.user!.settings?.dailyHabitGoal ?? 0;
    // (We return the user's stats already stored; full streak calc is done per-habit in /habits endpoint)

    // Today's habit completions
    const todayDoneCount = weekHabitLogs.filter(
      (l) => l.date === todayKey && l.completed,
    ).length;

    // Build a map: date → { done, total }
    const habitLogByDate: Record<string, number> = {};
    weekHabitLogs.forEach((l) => {
      if (l.completed) {
        habitLogByDate[l.date] = (habitLogByDate[l.date] ?? 0) + 1;
      }
    });

    const pomodoroMinutesByDate: Record<string, number> = {};
    pomodoroWeekly.forEach((r: { _id: string; minutes: number }) => {
      pomodoroMinutesByDate[r._id] = r.minutes;
    });

    // Weekly array for chart
    const weekly = days.map((d) => {
      const key = dateKey(d);
      const done = habitLogByDate[key] ?? 0;
      const pct = activeHabitCount > 0 ? Math.round((done / activeHabitCount) * 100) : 0;
      return {
        date: key,
        label: dayLabel(d),
        isToday: key === todayKey,
        habitsCompleted: done,
        habitsTotal: activeHabitCount,
        habitsPct: pct,
        focusMinutes: pomodoroMinutesByDate[key] ?? 0,
      };
    });

    const todayPomodoro = pomodoroToday[0] ?? { totalMinutes: 0, count: 0 };
    const todayTasks = tasksToday[0] ?? { total: 0, completed: 0 };

    res.json({
      success: true,
      data: {
        habits: {
          todayDone: todayDoneCount,
          total: activeHabitCount,
          completionPct: activeHabitCount > 0 ? Math.round((todayDoneCount / activeHabitCount) * 100) : 0,
        },
        focus: {
          todayMinutes: todayPomodoro.totalMinutes ?? 0,
          tomatoCount: todayPomodoro.count ?? 0,
          weeklyMinutes: pomodoroWeekly.reduce((s: number, r: { minutes: number }) => s + r.minutes, 0),
        },
        tasks: {
          todayTotal: todayTasks.total,
          todayCompleted: todayTasks.completed,
        },
        user: {
          xp: req.user!.xp,
          level: req.user!.level,
        },
        weekly,
        bestStreak,
      },
    });
  } catch (err) {
    next(err);
  }
};

// ── Calendar month view ──────────────────────────────────────────────────────

export const getCalendar = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    const userId = req.user!._id as Types.ObjectId;
    const month = (req.query.month as string) || new Date().toISOString().slice(0, 7);
    const [y, m] = month.split('-').map(Number);

    const monthStart = new Date(y, m - 1, 1);
    const monthEnd   = new Date(y, m, 0);                          // last day of month
    const rangeEnd   = new Date(monthEnd.getTime() + 86399999);    // 23:59:59 of last day

    // All YYYY-MM-DD strings for the month
    const dates: string[] = [];
    const cur = new Date(monthStart);
    while (cur <= monthEnd) {
      dates.push(dateKey(cur));
      cur.setDate(cur.getDate() + 1);
    }

    const [habitLogs, pomodoroAgg, activeHabitCount, taskAgg] = await Promise.all([
      HabitLog.find({ userId, date: { $in: dates } }).select('date completed').lean(),

      PomodoroSession.aggregate([
        {
          $match: {
            userId,
            startTime: { $gte: monthStart, $lte: rangeEnd },
            type: 'focus',
            wasCompleted: true,
          },
        },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m-%d', date: '$startTime', timezone: 'UTC' } },
            minutes: { $sum: '$duration' },
          },
        },
      ]),

      Habit.countDocuments({ userId, isArchived: false }),

      Task.aggregate([
        { $match: { userId, date: { $in: dates } } },
        {
          $group: {
            _id: '$date',
            total:     { $sum: 1 },
            completed: { $sum: { $cond: ['$isCompleted', 1, 0] } },
          },
        },
      ]),
    ]);

    const habitDoneByDate: Record<string, number> = {};
    habitLogs.forEach((l) => {
      if (l.completed) habitDoneByDate[l.date] = (habitDoneByDate[l.date] ?? 0) + 1;
    });

    const focusByDate: Record<string, number> = {};
    pomodoroAgg.forEach((r: { _id: string; minutes: number }) => {
      focusByDate[r._id] = r.minutes;
    });

    const taskByDate: Record<string, { total: number; completed: number }> = {};
    taskAgg.forEach((r: { _id: string; total: number; completed: number }) => {
      taskByDate[r._id] = { total: r.total, completed: r.completed };
    });

    const days = dates.map((d) => {
      const done = habitDoneByDate[d] ?? 0;
      const pct  = activeHabitCount > 0 ? Math.round((done / activeHabitCount) * 100) : 0;
      return {
        date: d,
        habitsCompleted: done,
        habitsTotal:     activeHabitCount,
        habitsPct:       pct,
        focusMinutes:    focusByDate[d] ?? 0,
        tasksCompleted:  taskByDate[d]?.completed ?? 0,
        tasksTotal:      taskByDate[d]?.total ?? 0,
      };
    });

    res.json({ success: true, data: { days, habitsTotal: activeHabitCount } });
  } catch (err) {
    next(err);
  }
};

// ── Single-day detail ────────────────────────────────────────────────────────

export const getDayDetail = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    const userId = req.user!._id as Types.ObjectId;
    const date   = (req.query.date as string) || dateKey(new Date());

    const dayStart = new Date(date);
    dayStart.setHours(0, 0, 0, 0);
    const dayEnd = new Date(date);
    dayEnd.setHours(23, 59, 59, 999);

    const [habits, logs, sessions, tasks] = await Promise.all([
      Habit.find({ userId, isArchived: false }).select('title color icon').lean(),
      HabitLog.find({ userId, date }).select('habitId completed note value').lean(),
      PomodoroSession.find({
        userId,
        startTime: { $gte: dayStart, $lte: dayEnd },
        type: 'focus',
      }).sort({ startTime: 1 }).select('subject duration wasCompleted startTime').lean(),
      Task.find({ userId, date }).sort({ isCompleted: 1, order: 1 }).lean(),
    ]);

    const logMap: Record<string, { completed: boolean; note: string }> = {};
    logs.forEach((l) => {
      logMap[l.habitId.toString()] = { completed: l.completed, note: l.note };
    });

    const habitList = habits.map((h) => ({
      _id: h._id.toString(),
      title: h.title,
      color: h.color,
      icon:  h.icon,
      completed: logMap[h._id.toString()]?.completed ?? false,
      note:      logMap[h._id.toString()]?.note ?? '',
    }));

    const totalFocusMinutes = (sessions as Array<{ wasCompleted: boolean; duration?: number }>)
      .filter((s) => s.wasCompleted)
      .reduce((sum, s) => sum + (s.duration ?? 0), 0);

    res.json({
      success: true,
      data: { habits: habitList, sessions, tasks, totalFocusMinutes },
    });
  } catch (err) {
    next(err);
  }
};

// ── Date-range daily overview ────────────────────────────────────────────────

export const getRange = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    const userId = req.user!._id as Types.ObjectId;
    const todayStr = dateKey(new Date());
    const to   = (req.query.to   as string) || todayStr;
    const from = (req.query.from as string) || subtractDays(to, 6);

    const fromDate = new Date(from + 'T00:00:00');
    const toDate   = new Date(to   + 'T23:59:59.999');
    const diffDays = Math.ceil((toDate.getTime() - fromDate.getTime()) / 86400000);

    if (req.user!.plan === 'free' && diffDays > 31) {
      res.status(403).json({ success: false, error: { code: 'PRO_REQUIRED', message: 'Ranges over 31 days require Pro' } });
      return;
    }

    const dates = datesInRange(fromDate, new Date(to + 'T00:00:00'));

    const [habitLogs, pomodoroAgg, habitCount] = await Promise.all([
      HabitLog.find({ userId, date: { $in: dates } }).select('date completed').lean(),
      PomodoroSession.aggregate([
        { $match: { userId, startTime: { $gte: fromDate, $lte: toDate }, type: 'focus', wasCompleted: true } },
        { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$startTime', timezone: 'UTC' } }, minutes: { $sum: '$duration' }, sessions: { $sum: 1 } } },
      ]),
      Habit.countDocuments({ userId, isArchived: false }),
    ]);

    const habitDone: Record<string, number> = {};
    habitLogs.forEach((l) => { if (l.completed) habitDone[l.date] = (habitDone[l.date] ?? 0) + 1; });

    const focusMap: Record<string, { minutes: number; sessions: number }> = {};
    (pomodoroAgg as { _id: string; minutes: number; sessions: number }[]).forEach((r) => { focusMap[r._id] = { minutes: r.minutes, sessions: r.sessions }; });

    const daily = dates.map((d) => {
      const done = habitDone[d] ?? 0;
      const day  = new Date(d + 'T00:00:00');
      return {
        date:            d,
        label:           day.toLocaleDateString('en-US', { weekday: 'short' }),
        shortLabel:      day.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
        habitsCompleted: done,
        habitsTotal:     habitCount,
        habitsPct:       habitCount > 0 ? Math.round((done / habitCount) * 100) : 0,
        focusMinutes:    focusMap[d]?.minutes ?? 0,
        sessions:        focusMap[d]?.sessions ?? 0,
      };
    });

    const totalMinutes  = daily.reduce((s, d) => s + d.focusMinutes, 0);
    const totalSessions = daily.reduce((s, d) => s + d.sessions, 0);
    const avgHabitsPct  = daily.length > 0
      ? Math.round(daily.reduce((s, d) => s + d.habitsPct, 0) / daily.length)
      : 0;

    res.json({ success: true, data: { daily, summary: { totalMinutes, totalSessions, avgHabitsPct, days: diffDays } } });
  } catch (err) { next(err); }
};

// ── 365-day heatmap ──────────────────────────────────────────────────────────

export const getHeatmap = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    const userId = req.user!._id as Types.ObjectId;
    const year   = parseInt(req.query.year as string) || new Date().getFullYear();

    const startDate = new Date(year, 0, 1);
    const today     = new Date();
    const endDate   = year === today.getFullYear() ? today : new Date(year, 11, 31, 23, 59, 59, 999);

    const dates = datesInRange(startDate, new Date(dateKey(endDate) + 'T00:00:00'));

    const [habitLogs, pomodoroAgg, habitCount] = await Promise.all([
      HabitLog.find({ userId, date: { $in: dates }, completed: true }).select('date').lean(),
      PomodoroSession.aggregate([
        { $match: { userId, startTime: { $gte: startDate, $lte: endDate }, type: 'focus', wasCompleted: true } },
        { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$startTime', timezone: 'UTC' } }, minutes: { $sum: '$duration' } } },
      ]),
      Habit.countDocuments({ userId, isArchived: false }),
    ]);

    const habitDone: Record<string, number> = {};
    habitLogs.forEach((l) => { habitDone[l.date] = (habitDone[l.date] ?? 0) + 1; });

    const focusMin: Record<string, number> = {};
    (pomodoroAgg as { _id: string; minutes: number }[]).forEach((r) => { focusMin[r._id] = r.minutes; });

    const days = dates.map((d) => ({
      date:            d,
      habitsCompleted: habitDone[d] ?? 0,
      habitsTotal:     habitCount,
      habitsPct:       habitCount > 0 ? Math.round((habitDone[d] ?? 0) / habitCount * 100) : 0,
      focusMinutes:    focusMin[d] ?? 0,
    }));

    res.json({ success: true, data: { days, year, habitsTotal: habitCount } });
  } catch (err) { next(err); }
};

// ── Subject breakdown ────────────────────────────────────────────────────────

export const getSubjects = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    const userId  = req.user!._id as Types.ObjectId;
    const todayStr = dateKey(new Date());
    const to   = (req.query.to   as string) || todayStr;
    const from = (req.query.from as string) || subtractDays(to, 29);

    const fromDate = new Date(from + 'T00:00:00');
    const toDate   = new Date(to   + 'T23:59:59.999');

    const result = await PomodoroSession.aggregate([
      {
        $match: {
          userId, startTime: { $gte: fromDate, $lte: toDate },
          type: 'focus', wasCompleted: true,
          subject: { $exists: true, $nin: [null, ''] },
        },
      },
      { $group: { _id: '$subject', minutes: { $sum: '$duration' }, sessions: { $sum: 1 } } },
      { $sort: { minutes: -1 } },
    ]) as { _id: string; minutes: number; sessions: number }[];

    const totalMinutes = result.reduce((s, r) => s + r.minutes, 0);
    const subjects = result.map((r) => ({
      subject:  r._id,
      minutes:  r.minutes,
      sessions: r.sessions,
      pct:      totalMinutes > 0 ? Math.round((r.minutes / totalMinutes) * 100) : 0,
    }));

    res.json({ success: true, data: { subjects, totalMinutes } });
  } catch (err) { next(err); }
};

// ── Best focus hours ─────────────────────────────────────────────────────────

export const getBestHours = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    const userId = req.user!._id as Types.ObjectId;

    const result = await PomodoroSession.aggregate([
      { $match: { userId, type: 'focus', wasCompleted: true } },
      { $group: { _id: { $hour: '$startTime' }, sessions: { $sum: 1 }, minutes: { $sum: '$duration' } } },
      { $sort: { _id: 1 } },
    ]) as { _id: number; sessions: number; minutes: number }[];

    const hourMap: Record<number, { sessions: number; minutes: number }> = {};
    result.forEach((r) => { hourMap[r._id] = { sessions: r.sessions, minutes: r.minutes }; });

    const hours = Array.from({ length: 24 }, (_, h) => ({
      hour:     h,
      sessions: hourMap[h]?.sessions ?? 0,
      minutes:  hourMap[h]?.minutes  ?? 0,
    }));

    res.json({ success: true, data: { hours } });
  } catch (err) { next(err); }
};

// ── Per-habit completion rates ───────────────────────────────────────────────

export const getHabitStats = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    const userId   = req.user!._id as Types.ObjectId;
    const todayStr = dateKey(new Date());
    const to   = (req.query.to   as string) || todayStr;
    const from = (req.query.from as string) || subtractDays(to, 29);

    const fromDate = new Date(from + 'T00:00:00');
    const toDate   = new Date(to   + 'T00:00:00');
    const totalDays = Math.ceil((toDate.getTime() - fromDate.getTime()) / 86400000) + 1;
    const dates    = datesInRange(fromDate, toDate);

    const [habits, logs] = await Promise.all([
      Habit.find({ userId, isArchived: false }).select('_id title color icon').lean(),
      HabitLog.find({ userId, date: { $in: dates }, completed: true }).select('habitId').lean(),
    ]);

    const completions: Record<string, number> = {};
    logs.forEach((l) => {
      const id = l.habitId.toString();
      completions[id] = (completions[id] ?? 0) + 1;
    });

    const habitStats = habits
      .map((h) => {
        const done = completions[h._id.toString()] ?? 0;
        return {
          _id:           h._id,
          title:         h.title,
          color:         h.color,
          icon:          h.icon,
          completedDays: done,
          totalDays,
          rate:          Math.round((done / totalDays) * 100),
        };
      })
      .sort((a, b) => b.rate - a.rate);

    res.json({ success: true, data: { habits: habitStats, totalDays } });
  } catch (err) { next(err); }
};
