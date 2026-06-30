import { Request, Response, NextFunction } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { User, IUser } from '../models/User';
import { env } from '../config/env';
import { BCRYPT_ROUNDS, COOKIE_OPTIONS } from '../config/constants';
import { createError } from '../middleware/errorHandler';
import { AuthRequest } from '../middleware/auth';

const generateTokens = (userId: string) => {
  const accessToken = jwt.sign({ userId }, env.JWT_ACCESS_SECRET, {
    expiresIn: env.JWT_ACCESS_EXPIRY as jwt.SignOptions['expiresIn'],
  });
  const refreshToken = jwt.sign({ userId }, env.JWT_REFRESH_SECRET, {
    expiresIn: env.JWT_REFRESH_EXPIRY as jwt.SignOptions['expiresIn'],
  });
  return { accessToken, refreshToken };
};

const safeUser = (user: IUser) => ({
  _id: user._id,
  name: user.name,
  email: user.email,
  avatar: user.avatar,
  timezone: user.timezone,
  plan: user.plan,
  planExpiresAt: user.planExpiresAt,
  xp: user.xp,
  level: user.level,
  settings: user.settings,
  createdAt: user.createdAt,
});

export const register = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { name, email, password } = req.body;

    if (!name || !email || !password) {
      throw createError('Name, email and password are required', 400, 'VALIDATION_ERROR');
    }
    if (password.length < 8) {
      throw createError('Password must be at least 8 characters', 400, 'VALIDATION_ERROR');
    }

    const existing = await User.findOne({ email: email.toLowerCase() });
    if (existing) {
      throw createError('Email already in use', 409, 'EMAIL_EXISTS');
    }

    const hashedPassword = await bcrypt.hash(password, BCRYPT_ROUNDS);
    const user = await User.create({ name: name.trim(), email: email.toLowerCase().trim(), password: hashedPassword });

    const { accessToken, refreshToken } = generateTokens(String(user._id));
    res.cookie('refreshToken', refreshToken, COOKIE_OPTIONS);

    res.status(201).json({
      success: true,
      data: { user: safeUser(user), accessToken },
    });
  } catch (err) {
    next(err);
  }
};

export const login = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      throw createError('Email and password are required', 400, 'VALIDATION_ERROR');
    }

    const user = await User.findOne({ email: email.toLowerCase() });
    if (!user) {
      throw createError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      throw createError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
    }

    const { accessToken, refreshToken } = generateTokens(String(user._id));
    res.cookie('refreshToken', refreshToken, COOKIE_OPTIONS);

    res.json({
      success: true,
      data: { user: safeUser(user), accessToken },
    });
  } catch (err) {
    next(err);
  }
};

export const refresh = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const token = req.cookies?.refreshToken || req.body?.refreshToken;
    if (!token) {
      throw createError('No refresh token', 401, 'UNAUTHORIZED');
    }

    const decoded = jwt.verify(token, env.JWT_REFRESH_SECRET) as { userId: string };
    const user = await User.findById(decoded.userId);
    if (!user) {
      throw createError('User not found', 401, 'UNAUTHORIZED');
    }

    const { accessToken, refreshToken: newRefreshToken } = generateTokens(String(user._id));
    res.cookie('refreshToken', newRefreshToken, COOKIE_OPTIONS);

    res.json({ success: true, data: { accessToken } });
  } catch (err) {
    if (err instanceof jwt.JsonWebTokenError) {
      next(createError('Invalid refresh token', 401, 'INVALID_TOKEN'));
    } else {
      next(err);
    }
  }
};

export const logout = (_req: Request, res: Response): void => {
  res.clearCookie('refreshToken');
  res.json({ success: true, data: null });
};

export const getMe = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!req.user) throw createError('Unauthorized', 401, 'UNAUTHORIZED');
    res.json({ success: true, data: { user: safeUser(req.user) } });
  } catch (err) {
    next(err);
  }
};
