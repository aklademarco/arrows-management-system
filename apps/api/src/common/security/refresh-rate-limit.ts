import { createHash } from 'node:crypto';
import type { Request } from 'express';
import { readRefreshCookie } from '../../auth/refresh-cookie';

/**
 * Track refresh attempts per session rather than per IP. Whole congregations
 * share one church Wi-Fi address, and every signed-in device refreshes roughly
 * once per access-token lifetime, so an IP bucket would lock people out during
 * services. Requests without a token fall back to the client IP.
 */
export function getRefreshAttemptTracker(request: Record<string, unknown>) {
  const refreshRequest = request as unknown as Request;
  const token = readRefreshCookie(refreshRequest);
  if (!token) {
    return `refresh-ip:${refreshRequest.ip || 'unknown'}`;
  }
  const digest = createHash('sha256').update(token).digest('hex');
  return `refresh-session:${digest.slice(0, 32)}`;
}
