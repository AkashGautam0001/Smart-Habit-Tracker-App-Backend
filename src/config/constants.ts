export const BCRYPT_ROUNDS = 12;

export const PAGINATION = {
  defaultLimit: 20,
  maxLimit: 100,
};

export const RATE_LIMIT = {
  windowMs: 15 * 60 * 1000,
  max: 100,
};

export const FREE_PLAN_LIMITS = {
  maxHabits: 10,
  sessionHistoryDays: 30,
  journalEntriesPerDay: 1,
  analyticsRangeDays: 31,
  maxGoals: 2,
  maxProjects: 0,
};

export const COOKIE_OPTIONS = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'strict' as const,
  maxAge: 7 * 24 * 60 * 60 * 1000,
};
