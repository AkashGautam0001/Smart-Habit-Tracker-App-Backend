export const AI_CONFIG = {
  dailyReviewModel:  'claude-haiku-4-5-20251001',
  weeklyReviewModel: 'claude-sonnet-4-6',
  studyPlanModel:    'claude-sonnet-4-6',
  reminderModel:     'claude-haiku-4-5-20251001',
  maxTokens: {
    daily:     500,
    weekly:   1000,
    studyPlan: 2000,
    reminder:  150,
  },
  cacheHours: {
    dailyReview:  24,
    weeklyReview: 168,
    reminder:     24,
  },
} as const;
