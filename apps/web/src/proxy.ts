import { NextResponse, type NextRequest } from "next/server";

import {
  ACCESS_COOKIES,
  REFRESH_COOKIES,
  SCOPE_ACCESS_COOKIES,
  accessCookieOptions,
  accessTokenNeedsRefresh,
  hasAdminRole,
  memberScopeAccessCookies,
  refreshCookieOptions,
  type SessionScope,
} from "@/lib/session-cookies";
import { refreshSession } from "@/lib/session-refresh";

type CookieWrite = { name: string; value: string | null; expires?: Date };

const SCOPE_PRIMARY_ACCESS: Record<SessionScope, string> = {
  member: ACCESS_COOKIES.member,
  admin: ACCESS_COOKIES.admin,
};

/**
 * Keeps people signed in: when a scope's short-lived access token is missing
 * or about to expire and a refresh token is present, mint a new one before the
 * page or server action runs. Updated cookies are written onto the incoming
 * request (so server code sees them immediately) and onto the response (so the
 * browser stores them). Authorization still happens in the API on every call.
 */
export async function proxy(request: NextRequest) {
  const writes: CookieWrite[] = [];

  for (const scope of ["member", "admin"] as const) {
    writes.push(...(await renewScope(request, scope)));
  }
  if (writes.length === 0) return NextResponse.next();

  for (const write of writes) {
    if (write.value === null) request.cookies.delete(write.name);
    else request.cookies.set(write.name, write.value);
  }
  const response = NextResponse.next({ request: { headers: request.headers } });
  for (const write of writes) {
    if (write.value === null) {
      response.cookies.delete(write.name);
    } else if (write.expires) {
      response.cookies.set(write.name, write.value, refreshCookieOptions(write.expires));
    } else {
      response.cookies.set(write.name, write.value, accessCookieOptions());
    }
  }
  return response;
}

async function renewScope(
  request: NextRequest,
  scope: SessionScope,
): Promise<CookieWrite[]> {
  const refreshToken = request.cookies.get(REFRESH_COOKIES[scope])?.value;
  if (!refreshToken) return [];

  const accessToken = request.cookies.get(SCOPE_PRIMARY_ACCESS[scope])?.value;
  if (!accessTokenNeedsRefresh(accessToken)) return [];

  const outcome = await refreshSession(refreshToken, {
    clientIp: request.headers.get("x-real-ip"),
    userAgent: request.headers.get("user-agent"),
  });

  if (outcome.status === "unavailable") return [];
  if (outcome.status === "rejected") return clearScope(scope);

  const granted =
    scope === "admin"
      ? hasAdminRole(outcome.roles)
        ? [ACCESS_COOKIES.admin]
        : []
      : memberScopeAccessCookies(outcome.roles);
  if (granted.length === 0) return clearScope(scope);

  return [
    {
      name: REFRESH_COOKIES[scope],
      value: outcome.refresh.token,
      expires: outcome.refresh.expiresAt,
    },
    ...SCOPE_ACCESS_COOKIES[scope].map((name) => ({
      name,
      value: granted.includes(name) ? outcome.accessToken : null,
    })),
  ];
}

function clearScope(scope: SessionScope): CookieWrite[] {
  return [REFRESH_COOKIES[scope], ...SCOPE_ACCESS_COOKIES[scope]].map(
    (name) => ({ name, value: null }),
  );
}

export const config = {
  // Pages and server actions only; skip build assets and public files.
  matcher: ["/((?!_next/static|_next/image|media/|.*\\.[a-zA-Z0-9]+$).*)"],
};
