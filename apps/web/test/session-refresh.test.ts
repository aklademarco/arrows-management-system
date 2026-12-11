import { NextRequest } from "next/server";

import { proxy } from "../src/proxy";
import {
  accessTokenNeedsRefresh,
  memberScopeAccessCookies,
  readIssuedRefreshToken,
} from "../src/lib/session-cookies";
import { refreshSession } from "../src/lib/session-refresh";

const apiUrl = "https://acms.test/api/v1";

function jwtExpiringIn(seconds: number): string {
  const payload = Buffer.from(
    JSON.stringify({ sub: "user-1", exp: Math.floor(Date.now() / 1000) + seconds }),
  ).toString("base64url");
  return `header.${payload}.signature`;
}

function refreshResponse(roles: string[], token = "rotated-token") {
  return new Response(
    JSON.stringify({ data: { accessToken: "fresh-access", user: { roles } } }),
    {
      status: 200,
      headers: [
        ["Content-Type", "application/json"],
        [
          "Set-Cookie",
          `arrows_refresh_token=${token}; Path=/api/v1/auth; Expires=Wed, 10 Mar 2027 00:00:00 GMT; HttpOnly; SameSite=Lax`,
        ],
      ],
    },
  );
}

let fetchMock: jest.SpiedFunction<typeof fetch>;

beforeEach(() => {
  fetchMock = jest.spyOn(globalThis, "fetch");
  jest.replaceProperty(process, "env", { ...process.env, API_URL: apiUrl });
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe("session cookie helpers", () => {
  it("reads the rotated refresh token and its expiry from the API response", () => {
    const issued = readIssuedRefreshToken(refreshResponse(["MEMBER"]));
    expect(issued).toEqual({
      token: "rotated-token",
      expiresAt: new Date("2027-03-10T00:00:00.000Z"),
    });
  });

  it("returns null when the API did not issue a refresh token", () => {
    expect(readIssuedRefreshToken(new Response("{}"))).toBeNull();
  });

  it("maps roles to member-scope portal cookies, pastors first", () => {
    expect(memberScopeAccessCookies(["MEMBER"])).toEqual(["acms_member_session"]);
    expect(memberScopeAccessCookies(["MEMBER", "DEPARTMENT_LEADER"])).toEqual([
      "acms_member_session",
      "acms_leader_session",
    ]);
    expect(
      memberScopeAccessCookies(["DEPARTMENT_LEADER", "PASTOR"]),
    ).toEqual(["acms_member_session", "acms_pastor_session"]);
  });

  it("refreshes missing, malformed or nearly expired access tokens only", () => {
    expect(accessTokenNeedsRefresh(undefined)).toBe(true);
    expect(accessTokenNeedsRefresh("not-a-jwt")).toBe(true);
    expect(accessTokenNeedsRefresh(jwtExpiringIn(30))).toBe(true);
    expect(accessTokenNeedsRefresh(jwtExpiringIn(600))).toBe(false);
  });
});

describe("refreshSession", () => {
  it("shares one API call between concurrent requests using the same token", async () => {
    fetchMock.mockResolvedValue(refreshResponse(["MEMBER"]));

    const [first, second] = await Promise.all([
      refreshSession("shared-token"),
      refreshSession("shared-token"),
    ]);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(first).toBe(second);
    expect(first).toMatchObject({ status: "refreshed", accessToken: "fresh-access" });
  });

  it("reports a rejected session when the API refuses the token", async () => {
    fetchMock.mockResolvedValue(new Response("{}", { status: 401 }));
    await expect(refreshSession("revoked-token")).resolves.toEqual({
      status: "rejected",
    });
  });

  it("keeps the session when the API is unreachable", async () => {
    fetchMock.mockRejectedValue(new TypeError("fetch failed"));
    await expect(refreshSession("offline-token")).resolves.toEqual({
      status: "unavailable",
    });
  });
});

describe("proxy", () => {
  function requestWithCookies(cookies: string) {
    return new NextRequest("https://app.test/leader", {
      headers: { cookie: cookies },
    });
  }

  it("does nothing when the access token is still fresh", async () => {
    const response = await proxy(
      requestWithCookies(
        `acms_member_session=${jwtExpiringIn(600)}; acms_member_refresh=proxy-fresh`,
      ),
    );
    expect(fetchMock).not.toHaveBeenCalled();
    expect(response.cookies.getAll()).toEqual([]);
  });

  it("renews an expired member session and re-derives portal cookies from roles", async () => {
    fetchMock.mockResolvedValue(
      refreshResponse(["MEMBER", "DEPARTMENT_LEADER"], "proxy-rotated"),
    );
    const request = requestWithCookies("acms_member_refresh=proxy-expired");

    const response = await proxy(request);

    expect(fetchMock).toHaveBeenCalledWith(
      `${apiUrl}/auth/refresh`,
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({
          Cookie: "arrows_refresh_token=proxy-expired",
        }),
      }),
    );
    expect(response.cookies.get("acms_member_refresh")?.value).toBe("proxy-rotated");
    expect(response.cookies.get("acms_member_session")?.value).toBe("fresh-access");
    expect(response.cookies.get("acms_leader_session")?.value).toBe("fresh-access");
    expect(response.cookies.get("acms_pastor_session")?.value).toBe("");
    // Server code in the same request sees the renewed token immediately.
    expect(request.cookies.get("acms_leader_session")?.value).toBe("fresh-access");
  });

  it("signs the scope out when the API rejects the refresh token", async () => {
    fetchMock.mockResolvedValue(new Response("{}", { status: 401 }));

    const response = await proxy(requestWithCookies("acms_admin_refresh=proxy-revoked"));

    expect(response.cookies.get("acms_admin_refresh")?.value).toBe("");
    expect(response.cookies.get("acms_admin_session")?.value).toBe("");
  });
});
