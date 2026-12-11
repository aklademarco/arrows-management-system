import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import {
  ACCESS_COOKIES,
  hasAdminRole,
  type SessionScope,
} from "./session-cookies";

async function currentRoles(accessToken: string): Promise<string[] | null> {
  const apiUrl = process.env.API_URL ?? "http://localhost:4000/api/v1";
  try {
    const response = await fetch(`${apiUrl}/auth/me`, {
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: "no-store",
      signal: AbortSignal.timeout(5_000),
    });
    if (!response.ok) return null;
    const body = (await response.json()) as { data?: { roles?: string[] } };
    return body.data?.roles ?? null;
  } catch {
    return null;
  }
}

/**
 * Skips sign-in screens for people who are already signed in, like a social
 * app does. The session is confirmed with the API first so a stale cookie can
 * never bounce between a portal and its sign-in page.
 */
export async function redirectIfSignedIn(scope: SessionScope): Promise<void> {
  const store = await cookies();
  const cookieName = scope === "admin" ? ACCESS_COOKIES.admin : ACCESS_COOKIES.member;
  const accessToken = store.get(cookieName)?.value;
  if (!accessToken) return;

  const roles = await currentRoles(accessToken);
  if (!roles) return;

  if (scope === "admin") {
    if (hasAdminRole(roles)) redirect("/admin/dashboard");
    return;
  }
  if (roles.includes("PASTOR")) redirect("/pastor");
  if (roles.includes("DEPARTMENT_LEADER")) redirect("/leader");
  redirect("/member");
}
