export type Celebrant = {
  memberId: string;
  firstName: string;
  lastName: string;
  otherNames: string | null;
  profilePhotoUrl: string | null;
  /** Date this year's birthday falls on (YYYY-MM-DD). Never the birth year. */
  celebrationDate: string;
  isToday: boolean;
  isSelf: boolean;
  wishSentAt: string | null;
};

export type BirthdayMonth = {
  month: string;
  today: string;
  scope: "CHURCH" | "TEAM";
  celebrants: Celebrant[];
};

export type WishResult = { status: "success" | "error"; message: string };

/** Sends a birthday wish with the caller's session token. */
export async function postBirthdayWish(
  token: string | undefined,
  memberId: string,
  message: string,
): Promise<WishResult | "unauthenticated"> {
  if (!token) return "unauthenticated";
  const text = message.trim();
  if (!text)
    return { status: "error", message: "Write a birthday message first." };
  if (text.length > 500)
    return {
      status: "error",
      message: "Keep the message under 500 characters.",
    };

  const apiUrl = process.env.API_URL ?? "http://localhost:4000/api/v1";
  let response: Response;
  try {
    response = await fetch(`${apiUrl}/birthdays/wishes`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ memberId, message: text }),
      cache: "no-store",
    });
  } catch {
    return {
      status: "error",
      message: "Couldn't reach the server. Try again.",
    };
  }
  if (response.status === 401) return "unauthenticated";
  const body = (await response.json().catch(() => null)) as {
    message?: string | string[];
  } | null;
  const apiMessage = Array.isArray(body?.message)
    ? body.message.join(" ")
    : body?.message;
  if (!response.ok)
    return {
      status: "error",
      message: apiMessage ?? "The wish could not be sent.",
    };
  return { status: "success", message: "Birthday wish sent 🎉" };
}
