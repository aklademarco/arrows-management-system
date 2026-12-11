import { cookies } from "next/headers";

import {
  REFRESH_COOKIES,
  SCOPE_ACCESS_COOKIES,
  readIssuedRefreshToken,
  refreshCookieOptions,
  type SessionScope,
} from "./session-cookies";
import { revokeRefreshToken } from "./session-refresh";

/** Persists the refresh token from an API login response for `scope`. */
export async function storeRefreshToken(
  scope: SessionScope,
  loginResponse: Response,
): Promise<void> {
  const issued = readIssuedRefreshToken(loginResponse);
  const store = await cookies();
  if (!issued) {
    store.delete(REFRESH_COOKIES[scope]);
    return;
  }
  store.set(
    REFRESH_COOKIES[scope],
    issued.token,
    refreshCookieOptions(issued.expiresAt),
  );
}

/** Revokes the scope's refresh token at the API and clears its cookies. */
export async function endSession(scope: SessionScope): Promise<void> {
  const store = await cookies();
  const refreshToken = store.get(REFRESH_COOKIES[scope])?.value;
  if (refreshToken) await revokeRefreshToken(refreshToken);
  store.delete(REFRESH_COOKIES[scope]);
  for (const name of SCOPE_ACCESS_COOKIES[scope]) store.delete(name);
}
