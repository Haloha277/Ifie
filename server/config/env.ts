import crypto from 'node:crypto';
import dotenv from 'dotenv';

dotenv.config();

const runtimeFallbackSecret = crypto.randomBytes(32).toString('hex');

export const env = {
  port: Number(process.env.PORT || 3000),
  nodeEnv: process.env.NODE_ENV || 'development',
  openRouterApiKey: (process.env.OPENROUTER_API_KEY || '').trim(),
  geminiApiKey: (process.env.GEMINI_API_KEY || '').trim(),
  sessionSecret: (process.env.SESSION_SECRET || '').trim() || runtimeFallbackSecret,
  appUrl: (process.env.APP_URL || '').trim(),
};
