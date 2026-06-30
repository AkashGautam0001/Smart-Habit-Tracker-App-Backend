import { Types } from 'mongoose';
import { User } from '../models/User';
import { HabitLog } from '../models/HabitLog';
import { PomodoroSession } from '../models/PomodoroSession';
import { Task } from '../models/Task';
import { ACHIEVEMENTS, ACHIEVEMENT_MAP } from '../config/achievements';

interface CheckContext {
  streak?: number;
  sessionStartHour?: number;  // 0-23, local hour of completed session
}

export async function checkAndUnlockAchievements(
  userId: Types.ObjectId,
  newLevel: number,
  context: CheckContext = {},
): Promise<string[]> {
  const user = await User.findById(userId).select('achievements xp').lean();
  if (!user) return [];

  const unlockedIds = new Set((user.achievements ?? []).map((a: { id: string }) => a.id));

  // Gather stats in parallel
  const [totalHabitsDone, totalPomodoros, totalTasks] = await Promise.all([
    HabitLog.countDocuments({ userId, completed: true }),
    PomodoroSession.countDocuments({ userId, type: 'focus', wasCompleted: true }),
    Task.countDocuments({ userId, isCompleted: true }),
  ]);

  const stats = {
    totalHabitsDone,
    totalPomodoros,
    totalTasks,
    level: newLevel,
    streak: context.streak ?? 0,
    sessionHour: context.sessionStartHour ?? -1,
  };

  const newlyUnlocked: string[] = [];

  for (const a of ACHIEVEMENTS) {
    if (unlockedIds.has(a.id)) continue;
    if (isUnlocked(a.id, stats)) newlyUnlocked.push(a.id);
  }

  if (newlyUnlocked.length === 0) return [];

  // Award bonus XP (flat increment — no recursive achievement checks)
  const bonusXP = newlyUnlocked.reduce((sum, id) => sum + (ACHIEVEMENT_MAP[id]?.xpReward ?? 0), 0);

  await User.updateOne(
    { _id: userId },
    {
      $inc: { xp: bonusXP },
      $push: {
        achievements: {
          $each: newlyUnlocked.map((id) => ({ id, unlockedAt: new Date() })),
        },
      },
    },
  );

  return newlyUnlocked;
}

function isUnlocked(id: string, s: {
  totalHabitsDone: number;
  totalPomodoros: number;
  totalTasks: number;
  level: number;
  streak: number;
  sessionHour: number;
}): boolean {
  switch (id) {
    // Habits
    case 'first_habit':  return s.totalHabitsDone >= 1;
    case 'habit_10':     return s.totalHabitsDone >= 10;
    case 'habit_100':    return s.totalHabitsDone >= 100;
    case 'habit_500':    return s.totalHabitsDone >= 500;
    case 'streak_7':     return s.streak >= 7;
    case 'streak_30':    return s.streak >= 30;
    case 'streak_100':   return s.streak >= 100;
    // Focus
    case 'first_tomato': return s.totalPomodoros >= 1;
    case 'tomato_10':    return s.totalPomodoros >= 10;
    case 'tomato_50':    return s.totalPomodoros >= 50;
    case 'tomato_100':   return s.totalPomodoros >= 100;
    // Tasks
    case 'first_task':   return s.totalTasks >= 1;
    case 'task_25':      return s.totalTasks >= 25;
    case 'task_100':     return s.totalTasks >= 100;
    // Milestones
    case 'level_5':      return s.level >= 5;
    case 'level_10':     return s.level >= 10;
    case 'level_25':     return s.level >= 25;
    case 'level_50':     return s.level >= 50;
    // Special
    case 'early_bird':   return s.sessionHour >= 0 && s.sessionHour < 7;
    case 'night_owl':    return s.sessionHour >= 22;
    default:             return false;
  }
}
