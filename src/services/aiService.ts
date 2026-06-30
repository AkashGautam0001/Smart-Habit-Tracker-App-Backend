import Anthropic from '@anthropic-ai/sdk';
import { Types } from 'mongoose';
import { env } from '../config/env';
import { AI_CONFIG } from '../config/ai.config';
import { AiCache } from '../models/AiCache';
import { Habit } from '../models/Habit';
import { HabitLog } from '../models/HabitLog';
import { PomodoroSession } from '../models/PomodoroSession';
import { Task } from '../models/Task';

const getClient = () => {
  if (!env.ANTHROPIC_API_KEY) throw new Error('ANTHROPIC_API_KEY is not configured');
  return new Anthropic({ apiKey: env.ANTHROPIC_API_KEY });
};

function isoWeekKey(date: string): string {
  const d = new Date(date + 'T00:00:00');
  const jan1 = new Date(d.getFullYear(), 0, 1);
  const week = Math.ceil(((d.getTime() - jan1.getTime()) / 86400000 + jan1.getDay() + 1) / 7);
  return `${d.getFullYear()}-W${String(week).padStart(2, '0')}`;
}

async function buildDailyContext(userId: Types.ObjectId, date: string) {
  const startOfDay = new Date(date + 'T00:00:00');
  const endOfDay   = new Date(date + 'T23:59:59');

  const [habits, sessions, tasks, logs] = await Promise.all([
    Habit.find({ userId, isArchived: false }),
    PomodoroSession.find({ userId, type: 'focus', startTime: { $gte: startOfDay, $lte: endOfDay } }),
    Task.find({ userId, date }),
    HabitLog.find({ userId, date }),
  ]);

  const logMap = new Map(logs.map((l) => [l.habitId.toString(), l]));
  const habitsSummary = habits.map((h) => ({
    title:     h.title,
    completed: logMap.get(h._id.toString())?.completed ?? false,
    category:  h.category,
  }));

  const completedSessions = sessions.filter((s) => s.wasCompleted);
  const totalFocusMin = completedSessions.reduce((sum, s) => sum + (s.duration ?? 0), 0);

  const subjectBreakdown: Record<string, number> = {};
  completedSessions.forEach((s) => {
    if (s.subject) subjectBreakdown[s.subject] = (subjectBreakdown[s.subject] ?? 0) + (s.duration ?? 0);
  });

  return {
    date,
    habitsTotal:     habits.length,
    habitsCompleted: habitsSummary.filter((h) => h.completed).length,
    habitsDone:      habitsSummary.filter((h) =>  h.completed).map((h) => h.title),
    habitsMissed:    habitsSummary.filter((h) => !h.completed).map((h) => h.title),
    pomodoroSessions: completedSessions.length,
    totalFocusMinutes: totalFocusMin,
    subjectBreakdown,
    tasksTotal:     tasks.length,
    tasksCompleted: tasks.filter((t) => t.isCompleted).length,
  };
}

async function buildWeeklyContext(userId: Types.ObjectId, date: string) {
  const days: string[] = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(date + 'T00:00:00');
    d.setDate(d.getDate() - i);
    days.push(d.toISOString().slice(0, 10));
  }

  const from = new Date(days[0] + 'T00:00:00');
  const to   = new Date(date  + 'T23:59:59');

  const [habits, allSessions, allTasks, allLogs] = await Promise.all([
    Habit.find({ userId, isArchived: false }),
    PomodoroSession.find({ userId, type: 'focus', startTime: { $gte: from, $lte: to } }),
    Task.find({ userId, date: { $in: days } }),
    HabitLog.find({ userId, date: { $in: days } }),
  ]);

  const dayStats = days.map((day) => {
    const logs     = allLogs.filter((l) => l.date === day);
    const sessions = allSessions.filter((s) => s.startTime.toISOString().slice(0, 10) === day && s.wasCompleted);
    const tasks    = allTasks.filter((t) => t.date === day && t.isCompleted);
    return {
      date:            day,
      habitsCompleted: logs.filter((l) => l.completed).length,
      habitsTotal:     habits.length,
      pomodoroSessions: sessions.length,
      focusMinutes:    sessions.reduce((sum, s) => sum + (s.duration ?? 0), 0),
      tasksCompleted:  tasks.length,
    };
  });

  const totals = dayStats.reduce(
    (acc, d) => ({
      habitsCompleted:  acc.habitsCompleted  + d.habitsCompleted,
      pomodoroSessions: acc.pomodoroSessions + d.pomodoroSessions,
      focusMinutes:     acc.focusMinutes     + d.focusMinutes,
      tasksCompleted:   acc.tasksCompleted   + d.tasksCompleted,
    }),
    { habitsCompleted: 0, pomodoroSessions: 0, focusMinutes: 0, tasksCompleted: 0 },
  );

  const subjectBreakdown: Record<string, number> = {};
  allSessions.filter((s) => s.wasCompleted).forEach((s) => {
    if (s.subject) subjectBreakdown[s.subject] = (subjectBreakdown[s.subject] ?? 0) + (s.duration ?? 0);
  });

  const bestDay = dayStats.reduce(
    (best, d) => (d.focusMinutes > best.focusMinutes ? d : best),
    dayStats[0],
  );

  return { week: `${days[0]} to ${days[6]}`, days: dayStats, totals, subjectBreakdown, habitCount: habits.length, bestDay };
}

export async function* streamDailyReview(userId: Types.ObjectId, date: string): AsyncGenerator<string> {
  const cached = await AiCache.findOne({ userId, type: 'daily_review', key: date });
  if (cached && new Date() < cached.expiresAt) {
    yield cached.content;
    return;
  }

  const ctx = await buildDailyContext(userId, date);
  const completionRate = ctx.habitsTotal > 0
    ? Math.round((ctx.habitsCompleted / ctx.habitsTotal) * 100) : 0;

  const prompt = `My productivity data for ${date}:

Habits: ${ctx.habitsCompleted}/${ctx.habitsTotal} (${completionRate}%)
✅ Done: ${ctx.habitsDone.join(', ') || 'none'}
❌ Missed: ${ctx.habitsMissed.join(', ') || 'none'}

Focus: ${ctx.pomodoroSessions} Pomodoros, ${ctx.totalFocusMinutes} minutes total
Subjects: ${Object.entries(ctx.subjectBreakdown).map(([s, m]) => `${s} ${m}min`).join(', ') || 'none'}

Tasks: ${ctx.tasksCompleted}/${ctx.tasksTotal} completed

Give me a personalized daily review in 3-4 sentences. Be specific about what went well, name the actual habits/subjects, and suggest one thing for tomorrow.`;

  let fullContent = '';

  try {
    const client = getClient();
    const stream = await client.messages.stream({
      model:      AI_CONFIG.dailyReviewModel,
      max_tokens: AI_CONFIG.maxTokens.daily,
      system:     'You are a friendly productivity coach. Give concise, encouraging, data-driven feedback. Reference specific habits and subjects by name. Keep it under 150 words.',
      messages:   [{ role: 'user', content: prompt }],
    });

    for await (const event of stream) {
      if (event.type === 'content_block_delta' && event.delta.type === 'text_delta') {
        fullContent += event.delta.text;
        yield event.delta.text;
      }
    }
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'AI service error';
    yield `Unable to generate review: ${msg}`;
    return;
  }

  const expiresAt = new Date();
  expiresAt.setHours(expiresAt.getHours() + AI_CONFIG.cacheHours.dailyReview);
  await AiCache.findOneAndUpdate(
    { userId, type: 'daily_review', key: date },
    { content: fullContent, expiresAt },
    { upsert: true },
  ).catch(() => { /* cache write failure is non-critical */ });
}

export async function* streamWeeklyReview(userId: Types.ObjectId, date: string): AsyncGenerator<string> {
  const key    = isoWeekKey(date);
  const cached = await AiCache.findOne({ userId, type: 'weekly_review', key });
  if (cached && new Date() < cached.expiresAt) {
    yield cached.content;
    return;
  }

  const ctx = await buildWeeklyContext(userId, date);
  const avgRate = ctx.habitCount > 0
    ? Math.round((ctx.totals.habitsCompleted / 7 / ctx.habitCount) * 100) : 0;

  const dayLines = ctx.days.map((d) =>
    `  ${d.date}: habits ${d.habitsCompleted}/${d.habitsTotal}, ${d.pomodoroSessions} Pomodoros (${d.focusMinutes}min), ${d.tasksCompleted} tasks`,
  ).join('\n');

  const prompt = `My weekly productivity for ${ctx.week}:

Daily breakdown:
${dayLines}

Totals: ${ctx.totals.pomodoroSessions} Pomodoros, ${ctx.totals.focusMinutes}min focus, ${ctx.totals.tasksCompleted} tasks
Habit avg: ${avgRate}% per day across ${ctx.habitCount} habits
Best day: ${ctx.bestDay.date} (${ctx.bestDay.focusMinutes}min)
Subjects: ${Object.entries(ctx.subjectBreakdown).map(([s, m]) => `${s} ${m}min`).join(', ') || 'none'}

Write a weekly review in 5-6 sentences covering: what went well, trends noticed, subject/habit wins, and one priority for next week.`;

  let fullContent = '';

  try {
    const client = getClient();
    const stream = await client.messages.stream({
      model:      AI_CONFIG.weeklyReviewModel,
      max_tokens: AI_CONFIG.maxTokens.weekly,
      system:     'You are a productivity coach specializing in learning and habit formation. Analyze weekly patterns and give actionable, personalized advice. Be specific and encouraging.',
      messages:   [{ role: 'user', content: prompt }],
    });

    for await (const event of stream) {
      if (event.type === 'content_block_delta' && event.delta.type === 'text_delta') {
        fullContent += event.delta.text;
        yield event.delta.text;
      }
    }
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'AI service error';
    yield `Unable to generate review: ${msg}`;
    return;
  }

  const expiresAt = new Date();
  expiresAt.setHours(expiresAt.getHours() + AI_CONFIG.cacheHours.weeklyReview);
  await AiCache.findOneAndUpdate(
    { userId, type: 'weekly_review', key },
    { content: fullContent, expiresAt },
    { upsert: true },
  ).catch(() => {});
}

export interface StudyWeek {
  week:            number;
  theme:           string;
  goals:           string[];
  dailySuggestion: string;
}

export async function generateStudyPlan(
  goalTitle:     string,
  durationWeeks: number,
  subjects:      string[],
): Promise<StudyWeek[]> {
  const client = getClient();

  const prompt = `Create a ${durationWeeks}-week study plan for: "${goalTitle}"
Subjects: ${subjects.join(', ')}

Return a JSON array with exactly ${durationWeeks} objects:
[
  {
    "week": 1,
    "theme": "short theme title (3-5 words)",
    "goals": ["specific measurable goal 1", "specific measurable goal 2"],
    "dailySuggestion": "one concrete daily action sentence"
  }
]

Return ONLY valid JSON, no markdown fences, no explanation.`;

  const response = await client.messages.create({
    model:      AI_CONFIG.studyPlanModel,
    max_tokens: AI_CONFIG.maxTokens.studyPlan,
    system:     'You are a study planning expert. Create structured, progressive study plans. Return ONLY valid JSON.',
    messages:   [{ role: 'user', content: prompt }],
  });

  const text = response.content[0].type === 'text' ? response.content[0].text : '[]';
  const match = text.match(/\[[\s\S]*\]/);
  if (!match) throw new Error('Failed to parse study plan response');

  return JSON.parse(match[0]) as StudyWeek[];
}

export async function getSmartReminder(userId: Types.ObjectId): Promise<string> {
  const today  = new Date().toISOString().slice(0, 10);
  const cached = await AiCache.findOne({ userId, type: 'reminder', key: today });
  if (cached && new Date() < cached.expiresAt) return cached.content;

  let text: string;

  try {
    const client = getClient();

    const from = new Date();
    from.setDate(from.getDate() - 30);
    const sessions = await PomodoroSession.find({ userId, type: 'focus', wasCompleted: true, startTime: { $gte: from } });

    const hourCounts = new Array<number>(24).fill(0);
    sessions.forEach((s) => { hourCounts[s.startTime.getHours()]++; });
    const peakHour = hourCounts.indexOf(Math.max(...hourCounts));
    const peakLabel = peakHour === 0 ? 'midnight' : peakHour < 12 ? `${peakHour} AM` : peakHour === 12 ? 'noon' : `${peakHour - 12} PM`;

    const prompt = `User stats: ${sessions.length} Pomodoro sessions in the last 30 days. Peak study time: ${peakLabel}.
Write a friendly smart reminder in 1 sentence referencing their peak hour. Like: "You usually crush it at 9 PM — ready for a session tonight?"`;

    const response = await client.messages.create({
      model:      AI_CONFIG.reminderModel,
      max_tokens: AI_CONFIG.maxTokens.reminder,
      system:     'Write motivational study reminders. One sentence only. Friendly and specific.',
      messages:   [{ role: 'user', content: prompt }],
    });

    text = response.content[0].type === 'text'
      ? response.content[0].text.trim()
      : "Time to build your streak — start your next focus session!";
  } catch {
    text = "Time to build your streak — start your next focus session!";
  }

  const expiresAt = new Date();
  expiresAt.setHours(expiresAt.getHours() + AI_CONFIG.cacheHours.reminder);
  await AiCache.findOneAndUpdate(
    { userId, type: 'reminder', key: today },
    { content: text, expiresAt },
    { upsert: true },
  ).catch(() => {});

  return text;
}
