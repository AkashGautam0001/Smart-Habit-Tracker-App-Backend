import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { env } from './config/env';
import { connectDB } from './config/db';
import { errorHandler } from './middleware/errorHandler';
import authRoutes from './routes/auth';
import habitRoutes from './routes/habits';
import pomodoroRoutes from './routes/pomodoro';
import taskRoutes from './routes/tasks';
import analyticsRoutes from './routes/analytics';
import userRoutes from './routes/users';
import journalRoutes from './routes/journal';
import subscriptionRoutes from './routes/subscriptions';
import goalRoutes from './routes/goals';
import projectRoutes from './routes/projects';
import aiRoutes     from './routes/ai';
import exportRoutes from './routes/export';

const app = express();

// Middleware
app.use(cors({
  origin: env.CLIENT_URL,
  credentials: true,
}));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

// Health check
app.get('/health', (_req, res) => {
  res.json({ success: true, data: { status: 'ok', env: env.NODE_ENV } });
});

// API routes
app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/habits', habitRoutes);
app.use('/api/v1/pomodoro', pomodoroRoutes);
app.use('/api/v1/tasks', taskRoutes);
app.use('/api/v1/analytics', analyticsRoutes);
app.use('/api/v1/users',   userRoutes);
app.use('/api/v1/journal',        journalRoutes);
app.use('/api/v1/subscriptions',  subscriptionRoutes);
app.use('/api/v1/goals',          goalRoutes);
app.use('/api/v1/projects',       projectRoutes);
app.use('/api/v1/ai',             aiRoutes);
app.use('/api/v1/export',         exportRoutes);

// Error handler (must be last)
app.use(errorHandler);

const start = async () => {
  await connectDB();
  app.listen(Number(env.PORT), () => {
    console.log(`🚀 Server running on http://localhost:${env.PORT}`);
  });
};

start();
