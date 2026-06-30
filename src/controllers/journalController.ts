import { Response, NextFunction } from 'express';
import { Types } from 'mongoose';
import { AuthRequest } from '../middleware/auth';
import { Journal } from '../models/Journal';

const todayStr = () => new Date().toISOString().slice(0, 10);
const FREE_CHAR_LIMIT = 500;

const stripHtml = (html: string) => html.replace(/<[^>]+>/g, '').trim();

export const getEntry = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    const userId = req.user!._id;
    const date = (req.query.date as string) || todayStr();

    if (req.user!.plan === 'free' && date !== todayStr()) {
      res.status(403).json({
        success: false,
        error: { code: 'PRO_REQUIRED', message: 'Accessing past journal entries requires Pro' },
      });
      return;
    }

    const entry = await Journal.findOne({ userId, date }).lean();
    res.json({ success: true, data: { entry: entry ?? null } });
  } catch (err) {
    next(err);
  }
};

export const upsertEntry = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    const userId = req.user!._id as Types.ObjectId;
    const { date, content = '', mood = null } = req.body;

    if (!date) {
      res.status(400).json({ success: false, error: { code: 'BAD_REQUEST', message: 'date is required' } });
      return;
    }

    if (req.user!.plan === 'free') {
      if (date !== todayStr()) {
        res.status(403).json({
          success: false,
          error: { code: 'PRO_REQUIRED', message: 'Editing past entries requires Pro' },
        });
        return;
      }
      const plain = stripHtml(content as string);
      if (plain.length > FREE_CHAR_LIMIT) {
        res.status(400).json({
          success: false,
          error: { code: 'CHAR_LIMIT', message: `Free plan is limited to ${FREE_CHAR_LIMIT} characters per entry` },
        });
        return;
      }
    }

    const plain = stripHtml(content as string);
    const wordCount = plain ? plain.split(/\s+/).filter(Boolean).length : 0;

    const entry = await Journal.findOneAndUpdate(
      { userId, date },
      { content, mood: mood ?? null, wordCount },
      { upsert: true, new: true },
    );

    res.json({ success: true, data: { entry } });
  } catch (err) {
    next(err);
  }
};

export const listEntries = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    const userId = req.user!._id;

    if (req.user!.plan === 'free') {
      res.status(403).json({
        success: false,
        error: { code: 'PRO_REQUIRED', message: 'Journal history requires Pro' },
      });
      return;
    }

    const { from, to } = req.query;
    const filter: Record<string, unknown> = { userId };
    if (from || to) {
      const dateFilter: Record<string, unknown> = {};
      if (from) dateFilter.$gte = from as string;
      if (to)   dateFilter.$lte = to as string;
      filter.date = dateFilter;
    }

    const entries = await Journal.find(filter).sort({ date: -1 }).limit(90).lean();
    res.json({ success: true, data: { entries } });
  } catch (err) {
    next(err);
  }
};
