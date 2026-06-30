import { HabitLog } from '../models/HabitLog';
import { Types } from 'mongoose';

function dateStr(d: Date) {
  return d.toISOString().slice(0, 10);
}

function subtractDays(date: Date, days: number) {
  const d = new Date(date);
  d.setDate(d.getDate() - days);
  return d;
}

export async function getCurrentStreak(habitId: Types.ObjectId): Promise<number> {
  const logs = await HabitLog.find({ habitId, completed: true })
    .sort({ date: -1 })
    .select('date')
    .lean();

  if (!logs.length) return 0;

  const today = dateStr(new Date());
  const logSet = new Set(logs.map((l) => l.date));

  // streak can start from today or yesterday (don't break for not yet logged today)
  let streak = 0;
  const startOffset = logSet.has(today) ? 0 : 1;

  for (let i = startOffset; i < 400; i++) {
    const d = dateStr(subtractDays(new Date(), i));
    if (logSet.has(d)) {
      streak++;
    } else {
      break;
    }
  }

  return streak;
}

export async function getLongestStreak(habitId: Types.ObjectId): Promise<number> {
  const logs = await HabitLog.find({ habitId, completed: true })
    .sort({ date: 1 })
    .select('date')
    .lean();

  if (!logs.length) return 0;

  let longest = 1;
  let current = 1;

  for (let i = 1; i < logs.length; i++) {
    const prev = new Date(logs[i - 1].date);
    const curr = new Date(logs[i].date);
    const diffDays = Math.round((curr.getTime() - prev.getTime()) / 86400000);

    if (diffDays === 1) {
      current++;
      longest = Math.max(longest, current);
    } else if (diffDays > 1) {
      current = 1;
    }
  }

  return longest;
}
