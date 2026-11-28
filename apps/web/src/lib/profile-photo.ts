import { uploadImage } from "./media-upload";

/**
 * Profile photo upload and removal, shared by the member, leader and pastor
 * portals. Every outcome is returned rather than thrown: Next.js hides thrown
 * Server Action messages in production. The API deletes the previous photo's
 * file when it is replaced or removed.
 */
export type PhotoResult =
  | { ok: true; url: string | null }
  | { ok: false; error: string; signedOut?: true };

const apiUrl = () => process.env.API_URL ?? "http://localhost:4000/api/v1";

async function saveReference(
  token: string,
  url: string | null,
): Promise<PhotoResult> {
  let response: Response;
  try {
    response = await fetch(`${apiUrl()}/members/me/profile-photo`, {
      method: "PATCH",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ profilePhotoUrl: url }),
      cache: "no-store",
    });
  } catch (error) {
    console.error(
      "Profile photo save failed: API unreachable.",
      error instanceof Error ? (error.cause ?? error.message) : error,
    );
    return {
      ok: false,
      error: "The church server could not be reached. Try again.",
    };
  }
  if (response.status === 401)
    return { ok: false, error: "Sign in again.", signedOut: true };
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as {
      message?: string | string[];
    } | null;
    const message = Array.isArray(body?.message)
      ? body.message.join(" ")
      : (body?.message ?? "The photo could not be saved to your profile.");
    console.error(`Profile photo save failed (${response.status}): ${message}`);
    return { ok: false, error: message };
  }
  return { ok: true, url };
}

export async function uploadProfilePhoto(
  token: string,
  imageData: string,
): Promise<PhotoResult> {
  const uploaded = await uploadImage({
    token,
    dataUrl: imageData,
    purpose: "PROFILE_PHOTO",
  });
  if (!uploaded.ok) return uploaded;
  return saveReference(token, uploaded.url);
}

export function removeProfilePhoto(token: string): Promise<PhotoResult> {
  return saveReference(token, null);
}
