import { User } from '../models/User';
import { Types } from 'mongoose';
import { checkAndUnlockAchievements } from './achievementService';

const XP_VALUES: Record<string, number> = {
  habitCompleted:       15,
  pomodoroCompleted:    25,
  taskCompleted:        20,
  streakMilestone7:     50,
  streakMilestone30:   150,
  streakMilestone100:  500,
};

const LEVEL_THRESHOLDS = [
  0, 100, 250, 500, 900, 1400, 2000, 2800, 3800, 5000,
  6500, 8200, 10200, 12500, 15200, 18200, 21700, 25700, 30200, 35200,
];

function getLevelFromXP(xp: number): number {
  let level = 1;
  for (let i = 1; i < LEVEL_THRESHOLDS.length; i++) {
    if (xp >= LEVEL_THRESHOLDS[i]) level = i + 1;
    else break;
  }
  return level;
}

export interface XPContext {
  streak?: number;
  sessionStartHour?: number;
}

export interface XPResult {
  xp: number;
  level: number;
  leveledUp: boolean;
  newAchievements: string[];
}

export async function awardXP(
  userId: Types.ObjectId,
  event: string,
  context: XPContext = {},
): Promise<XPResult> {
  const amount = XP_VALUES[event] ?? 0;
  if (!amount) return { xp: 0, level: 1, leveledUp: false, newAchievements: [] };

  const user = await User.findById(userId);
  if (!user) return { xp: 0, level: 1, leveledUp: false, newAchievements: [] };

  const oldLevel = getLevelFromXP(user.xp);
  user.xp += amount;
  const newLevel = getLevelFromXP(user.xp);
  user.level = newLevel;
  await user.save();

  const newAchievements = await checkAndUnlockAchievements(userId, newLevel, context);

  return { xp: user.xp, level: newLevel, leveledUp: newLevel > oldLevel, newAchievements };
}
