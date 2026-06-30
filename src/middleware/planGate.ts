import { Response, NextFunction } from 'express';
import { AuthRequest } from './auth';
import { createError } from './errorHandler';

const isPlanExpired = (expiresAt?: Date): boolean => {
  if (!expiresAt) return false;
  return new Date() > new Date(expiresAt);
};

export const requirePro = (
  req: AuthRequest,
  _res: Response,
  next: NextFunction
): void => {
  const user = req.user;
  if (!user) {
    return next(createError('Unauthorized', 401, 'UNAUTHORIZED'));
  }

  if (user.plan !== 'pro' || isPlanExpired(user.planExpiresAt)) {
    return next(createError('This feature requires a Pro plan', 403, 'PRO_REQUIRED'));
  }

  next();
};
