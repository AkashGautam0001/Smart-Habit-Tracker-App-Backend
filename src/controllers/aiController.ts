import { Response, NextFunction } from 'express';
import { Types } from 'mongoose';
import { AuthRequest } from '../middleware/auth';
import { streamDailyReview, streamWeeklyReview, generateStudyPlan, getSmartReminder } from '../services/aiService';

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

async function sendStream(
  generator: AsyncGenerator<string>,
  res: Response,
): Promise<void> {
  res.setHeader('Content-Type',  'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection',    'keep-alive');
  res.flushHeaders();

  try {
    for await (const chunk of generator) {
      res.write(`data: ${JSON.stringify({ text: chunk })}\n\n`);
    }
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Stream error';
    res.write(`data: ${JSON.stringify({ error: msg })}\n\n`);
  }

  res.write('data: [DONE]\n\n');
  res.end();
}

export const dailyReview = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    const userId = req.user!._id as Types.ObjectId;
    const date   = (req.body.date as string | undefined) ?? today();
    const gen    = streamDailyReview(userId, date);
    await sendStream(gen, res);
  } catch (err) { next(err); }
};

export const weeklyReview = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    const userId = req.user!._id as Types.ObjectId;
    const date   = (req.body.date as string | undefined) ?? today();
    const gen    = streamWeeklyReview(userId, date);
    await sendStream(gen, res);
  } catch (err) { next(err); }
};

export const studyPlan = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { goalTitle, durationWeeks = 4, subjects = [] } = req.body as {
      goalTitle: string; durationWeeks?: number; subjects?: string[];
    };

    if (!goalTitle?.trim()) {
      res.status(400).json({ success: false, error: { code: 'VALIDATION_ERROR', message: 'goalTitle is required' } });
      return;
    }

    const plan = await generateStudyPlan(goalTitle.trim(), Math.max(1, Math.min(12, durationWeeks)), subjects);
    res.json({ success: true, data: { plan } });
  } catch (err) { next(err); }
};

export const smartReminder = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    const userId   = req.user!._id as Types.ObjectId;
    const reminder = await getSmartReminder(userId);
    res.json({ success: true, data: { reminder } });
  } catch (err) { next(err); }
};
