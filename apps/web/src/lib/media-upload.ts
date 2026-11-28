/**
 * Uploads an image to the church's own server (the API's /media endpoint).
 * The API checks the file is a real image, strips its metadata, shrinks it and
 * stores it on the VPS. Server-side only: callers pass the signed-in token.
 *
 * Outcomes are returned rather than thrown because Next.js hides thrown
 * Server Action messages in production.
 */
export type MediaPurpose =
  "PROFILE_PHOTO" | "FEED_FLYER" | "PUBLICITY_FLYER" | "PREACHER_IMAGE";

export type UploadResult =
  | { ok: true; url: string; key: string }
  | { ok: false; error: string; signedOut?: true };

const DATA_URL =
  /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+={0,2})$/;
const MAX_BYTES = 5_000_000;

const apiUrl = () => process.env.API_URL ?? "http://localhost:4000/api/v1";

export async function uploadImage(input: {
  token: string;
  dataUrl: string;
  purpose: MediaPurpose;
}): Promise<UploadResult> {
  const match = DATA_URL.exec(input.dataUrl);
  const bytes = match ? Buffer.from(match[2], "base64") : null;
  if (!match || !bytes || bytes.length === 0 || bytes.length > MAX_BYTES)
    return {
      ok: false,
      error: "Choose a JPEG, PNG, or WebP image no larger than 5 MB.",
    };

  const form = new FormData();
  form.set("purpose", input.purpose);
  form.set("file", new Blob([bytes], { type: match[1] }), "upload");

  let response: Response;
  try {
    response = await fetch(`${apiUrl()}/media`, {
      method: "POST",
      headers: { Authorization: `Bearer ${input.token}` },
      body: form,
      cache: "no-store",
    });
  } catch (error) {
    console.error(
      "Image upload failed: API unreachable.",
      error instanceof Error ? (error.cause ?? error.message) : error,
    );
    return {
      ok: false,
      error: "The church server could not be reached. Try again.",
    };
  }
  if (response.status === 401)
    return { ok: false, error: "Sign in again.", signedOut: true };

  const body = (await response.json().catch(() => null)) as {
    message?: string | string[];
    data?: { url?: string; key?: string };
  } | null;
  if (!response.ok || !body?.data?.url || !body.data.key) {
    const message = Array.isArray(body?.message)
      ? body.message.join(" ")
      : (body?.message ?? "The image could not be uploaded.");
    console.error(`Image upload failed (${response.status}): ${message}`);
    return { ok: false, error: message };
  }
  return { ok: true, url: body.data.url, key: body.data.key };
}
