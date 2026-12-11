/**
 * Session cookie contract shared by the login actions, logout actions and the
 * request proxy (src/proxy.ts). Pure helpers only — no `next/headers` — so the
 * proxy can import it.
 *
 * Two independent sessions can live in one browser:
 * - "member" scope: members, department leaders and pastors (/login)
 * - "admin" scope: administrators (/admin/login)
 *
 * Each scope keeps a short-lived access token (read by server code) and a
 * long-lived, rotating refresh token used to mint new access tokens, so people
 * sign in once and stay signed in like on a social app.
 */

export const ACCESS_TOKEN_MAX_AGE_SECONDS = 15 * 60;

/** Name of the refresh cookie the API sets on its own auth routes. */
export const API_REFRESH_COOKIE = "arrows_refresh_token";

export type SessionScope = "member" | "admin";

export const ACCESS_COOKIES = {
  member: "acms_member_session",
  leader: "acms_leader_session",
  pastor: "acms_pastor_session",
  admin: "acms_admin_session",
} as const;

export const REFRESH_COOKIES: Record<SessionScope, string> = {
  member: "acms_member_refresh",
  admin: "acms_admin_refresh",
};

/** Access cookies owned by each scope, cleared together on sign-out. */
export const SCOPE_ACCESS_COOKIES: Record<SessionScope, readonly string[]> = {
  member: [ACCESS_COOKIES.member, ACCESS_COOKIES.leader, ACCESS_COOKIES.pastor],
  admin: [ACCESS_COOKIES.admin],
};

type CookieOptions = {
  httpOnly: true;
  secure: boolean;
  sameSite: "lax";
  path: "/";
  maxAge?: number;
  expires?: Date;
};

function baseCookieOptions(): Omit<CookieOptions, "maxAge" | "expires"> {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
  };
}

export function accessCookieOptions(): CookieOptions {
  return { ...baseCookieOptions(), maxAge: ACCESS_TOKEN_MAX_AGE_SECONDS };
}

export function refreshCookieOptions(expires: Date): CookieOptions {
  return { ...baseCookieOptions(), expires };
}

export type IssuedRefreshToken = { token: string; expiresAt: Date };

/**
 * Pulls the refresh token out of an API auth response. The API delivers it as
 * an HTTP-only cookie; because the web server calls the API server-to-server,
 * we re-issue it as our own first-party cookie.
 */
export function readIssuedRefreshToken(
  response: Response,
): IssuedRefreshToken | null {
  for (const header of response.headers.getSetCookie()) {
    const [pair, ...attributes] = header.split(";");
    const separator = pair.indexOf("=");
    if (separator === -1) continue;
    if (pair.slice(0, separator).trim() !== API_REFRESH_COOKIE) continue;

    const token = decodeURIComponent(pair.slice(separator + 1).trim());
    if (!token) return null;

    let expiresAt = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000);
    for (const attribute of attributes) {
      const [key, ...rest] = attribute.split("=");
      const name = key.trim().toLowerCase();
      const value = rest.join("=").trim();
      if (name === "expires") {
        const parsed = new Date(value);
        if (!Number.isNaN(parsed.getTime())) expiresAt = parsed;
      } else if (name === "max-age") {
        const seconds = Number(value);
        if (Number.isFinite(seconds)) {
          expiresAt = new Date(Date.now() + seconds * 1000);
        }
      }
    }
    return { token, expiresAt };
  }
  return null;
}

/**
 * Which member-scope access cookies an account should hold. Pastors take
 * precedence over leaders, matching where /login sends them.
 */
export function memberScopeAccessCookies(roles: readonly string[]): string[] {
  const names: string[] = [ACCESS_COOKIES.member];
  if (roles.includes("PASTOR")) names.push(ACCESS_COOKIES.pastor);
  else if (roles.includes("DEPARTMENT_LEADER")) names.push(ACCESS_COOKIES.leader);
  return names;
}

export function hasAdminRole(roles: readonly string[]): boolean {
  return roles.includes("SUPER_ADMIN") || roles.includes("ADMIN");
}

/**
 * True when the access token is missing, unreadable, or expires within
 * `skewSeconds`. The signature is not checked here — the API verifies it on
 * every call; this only decides whether to refresh proactively.
 */
export function accessTokenNeedsRefresh(
  token: string | undefined,
  nowMs = Date.now(),
  skewSeconds = 60,
): boolean {
  if (!token) return true;
  const payload = token.split(".")[1];
  if (!payload) return true;
  try {
    const { exp } = JSON.parse(
      Buffer.from(payload, "base64url").toString("utf8"),
    ) as { exp?: unknown };
    if (typeof exp !== "number") return true;
    return exp * 1000 - nowMs <= skewSeconds * 1000;
  } catch {
    return true;
  }
}
