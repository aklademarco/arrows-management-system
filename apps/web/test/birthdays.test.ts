import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { sendLeaderBirthdayWish } from "../src/app/leader/birthdays/actions";
import {
  formatBirthdayDay,
  formatBirthdayMonth,
  shiftMonth,
} from "../src/components/birthdays/birthday-format";

jest.mock("next/headers", () => ({ cookies: jest.fn() }));
jest.mock("next/cache", () => ({ revalidatePath: jest.fn() }));
jest.mock("next/navigation", () => ({ redirect: jest.fn() }));

const memberId = "11111111-1111-4111-8111-111111111111";

function session(value: string | undefined) {
  jest.mocked(cookies).mockResolvedValue({
    get: () => (value ? { value } : undefined),
  } as unknown as Awaited<ReturnType<typeof cookies>>);
}

afterEach(() => jest.restoreAllMocks());

describe("birthday formatting", () => {
  it("formats calendar dates without shifting the day", () => {
    expect(formatBirthdayDay("2026-11-28")).toContain("28");
    expect(formatBirthdayMonth("2026-11")).toContain("2026");
  });

  it("moves between months across year boundaries", () => {
    expect(shiftMonth("2026-12", 1)).toBe("2027-01");
    expect(shiftMonth("2026-01", -1)).toBe("2025-12");
  });
});

describe("sendLeaderBirthdayWish", () => {
  it("posts the trimmed wish with the leader session", async () => {
    session("leader-session");
    const fetchMock = jest
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(
        new Response(JSON.stringify({ data: {} }), { status: 201 }),
      );

    const result = await sendLeaderBirthdayWish(
      memberId,
      "  Happy birthday!  ",
    );

    expect(result.status).toBe("success");
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toMatch(/\/birthdays\/wishes$/);
    expect(init?.headers).toMatchObject({
      Authorization: "Bearer leader-session",
    });
    expect(JSON.parse(String(init?.body))).toEqual({
      memberId,
      message: "Happy birthday!",
    });
  });

  it("does not call the API for an empty message", async () => {
    session("leader-session");
    const fetchMock = jest.spyOn(globalThis, "fetch");
    const result = await sendLeaderBirthdayWish(memberId, "   ");
    expect(result.status).toBe("error");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("shows the API's reason when a wish is refused", async () => {
    session("leader-session");
    jest
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(
        new Response(
          JSON.stringify({
            message: "You have already sent Ama a birthday wish today.",
          }),
          { status: 409 },
        ),
      );
    await expect(sendLeaderBirthdayWish(memberId, "Hi")).resolves.toEqual({
      status: "error",
      message: "You have already sent Ama a birthday wish today.",
    });
  });

  it("sends signed-out leaders to login", async () => {
    session(undefined);
    await sendLeaderBirthdayWish(memberId, "Hi");
    expect(redirect).toHaveBeenCalledWith("/login");
  });
});
