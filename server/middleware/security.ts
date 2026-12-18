import type { NextFunction, Request, Response } from 'express';
import { getOrCreateSession, type SessionAiConfig } from '../services/sessionStore.ts';

export interface SessionRequest extends Request {
  ifieSessionId?: string;
  ifieSessionToken?: string;
  ifieAiConfig?: SessionAiConfig;
}

export function extractBearerToken(req: Request): string | undefined {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  return undefined;
}

export function attachSession(req: SessionRequest, res: Response, next: NextFunction): void {
  const bearer = extractBearerToken(req);
  const { token, record } = getOrCreateSession(bearer);
  req.ifieSessionId = record.id;
  req.ifieSessionToken = token;
  req.ifieAiConfig = record.aiConfig;
  res.setHeader('X-IFIE-Session-Token', token);
  next();
}
