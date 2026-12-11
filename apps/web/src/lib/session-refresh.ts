import {
  API_REFRESH_COOKIE,
  readIssuedRefreshToken,
  type IssuedRefreshToken,
} from "./session-cookies";

export type RefreshOutcome =
  | {
      status: "refreshed";
      accessToken: string;
      refresh: IssuedRefreshToken;
      roles: string[];
    }
  /** The API rejected the session (revoked, expired, reused, inactive). */
  | { status: "rejected" }
  /** The API could not be reached; keep the session and retry later. */
  | { status: "unavailable" };

type RefreshRequestContext = {
  clientIp?: string | null;
  userAgent?: string | null;
};

/**
 * How long a completed refresh is shared with late requests that still carry
 * the old token (parallel prefetches, other tabs). The API rotates refresh
 * tokens and treats a second use of an old one as theft, so without this a
 * burst of requests would sign the person out.
 */
const SHARED_RESULT_TTL_MS = 30_000;

const inFlight = new Map<string, Promise<RefreshOutcome>>();

export function refreshSession(
  refreshToken: string,
  context: RefreshRequestContext = {},
): Promise<RefreshOutcome> {
  const existing = inFlight.get(refreshToken);
  if (existing) return existing;

  const pending = callRefreshEndpoint(refreshToken, context);
  inFlight.set(refreshToken, pending);
  pending.then((outcome) => {
    // Let transient failures retry on the next request.
    const ttl = outcome.status === "unavailable" ? 0 : SHARED_RESULT_TTL_MS;
    setTimeout(() => inFlight.delete(refreshToken), ttl).unref?.();
  });
  return pending;
}

async function callRefreshEndpoint(
  refreshToken: string,
  context: RefreshRequestContext,
): Promise<RefreshOutcome> {
  const apiUrl = process.env.API_URL ?? "http://localhost:4000/api/v1";
  const headers: Record<string, string> = {
    Cookie: `${API_REFRESH_COOKIE}=${encodeURIComponent(refreshToken)}`,
  };
  if (context.clientIp) headers["X-Forwarded-For"] = context.clientIp;
  if (context.userAgent) headers["User-Agent"] = context.userAgent;

  let response: Response;
  try {
    response = await fetch(`${apiUrl}/auth/refresh`, {
      method: "POST",
      headers,
      cache: "no-store",
      signal: AbortSignal.timeout(8_000),
    });
  } catch {
    return { status: "unavailable" };
  }

  if (response.status === 401 || response.status === 403) {
    return { status: "rejected" };
  }
  if (!response.ok) return { status: "unavailable" };

  try {
    const body = (await response.json()) as {
      data?: { accessToken?: string; user?: { roles?: string[] } };
    };
    const accessToken = body.data?.accessToken;
    const refresh = readIssuedRefreshToken(response);
    if (!accessToken || !refresh) return { status: "unavailable" };
    return {
      status: "refreshed",
      accessToken,
      refresh,
      roles: body.data?.user?.roles ?? [],
    };
  } catch {
    return { status: "unavailable" };
  }
}

/** Revokes a refresh token at the API. Best effort: sign-out always proceeds. */
export async function revokeRefreshToken(refreshToken: string): Promise<void> {
  const apiUrl = process.env.API_URL ?? "http://localhost:4000/api/v1";
  try {
    await fetch(`${apiUrl}/auth/logout`, {
      method: "POST",
      headers: {
        Cookie: `${API_REFRESH_COOKIE}=${encodeURIComponent(refreshToken)}`,
      },
      cache: "no-store",
      signal: AbortSignal.timeout(5_000),
    });
  } catch {
    /* The token still expires on its own; local cookies are cleared anyway. */
  }
}
