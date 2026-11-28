import { createHash } from "node:crypto";

/**
 * Profile photo upload and removal, shared by the member, leader and pastor
 * portals. Every outcome is returned rather than thrown: Next.js hides thrown
 * Server Action messages in production, which left people with a generic
 * "couldn't update" and no way to tell why. Failures are also logged (never
 * with secret values) so operators can see them in the container logs.
 */
export type PhotoResult =
  | { ok: true; url: string | null }
  | { ok: false; error: string; signedOut?: true };

const FOLDER = "acms/members";
const IMAGE_PATTERN =
  /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/;

const apiUrl = () => process.env.API_URL ?? "http://localhost:4000/api/v1";

function fail(stage: string, error: string, detail?: unknown): PhotoResult {
  console.error(
    `Profile photo ${stage} failed: ${error}`,
    detail instanceof Error ? (detail.cause ?? detail.message) : (detail ?? ""),
  );
  return { ok: false, error };
}

function cloudinary() {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;
  return cloudName && apiKey && apiSecret
    ? { cloudName, apiKey, apiSecret }
    : null;
}

/** Cloudinary signs the parameters sorted alphabetically, then the secret. */
function sign(params: Record<string, string>, apiSecret: string) {
  const payload = Object.keys(params)
    .sort()
    .map((key) => `${key}=${params[key]}`)
    .join("&");
  return createHash("sha1").update(`${payload}${apiSecret}`).digest("hex");
}

async function apiMessage(response: Response, fallback: string) {
  const body = (await response.json().catch(() => null)) as {
    message?: string | string[];
  } | null;
  return Array.isArray(body?.message)
    ? body.message.join(" ")
    : (body?.message ?? fallback);
}

async function memberId(token: string): Promise<string | PhotoResult> {
  let response: Response;
  try {
    response = await fetch(`${apiUrl()}/members/me`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
    });
  } catch (error) {
    return fail(
      "profile lookup",
      "The church server could not be reached. Try again.",
      error,
    );
  }
  if (response.status === 401)
    return { ok: false, error: "Sign in again.", signedOut: true };
  if (!response.ok)
    return fail(
      "profile lookup",
      "Your profile could not be loaded.",
      response.status,
    );
  const body = (await response.json()) as { data: { id: string } };
  return body.data.id;
}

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
    return fail(
      "save",
      "The church server could not be reached. Try again.",
      error,
    );
  }
  if (response.status === 401)
    return { ok: false, error: "Sign in again.", signedOut: true };
  if (!response.ok) {
    const message = await apiMessage(
      response,
      "The photo could not be saved to your profile.",
    );
    return fail("save", message, response.status);
  }
  return { ok: true, url };
}

async function callCloudinary(
  action: "upload" | "destroy",
  cloudName: string,
  form: FormData,
): Promise<{ secure_url?: string; result?: string } | PhotoResult> {
  let response: Response;
  try {
    response = await fetch(
      `https://api.cloudinary.com/v1_1/${cloudName}/image/${action}`,
      { method: "POST", body: form },
    );
  } catch (error) {
    return fail(
      `Cloudinary ${action}`,
      "The photo service could not be reached from the server. Try again shortly.",
      error,
    );
  }
  const body = (await response.json().catch(() => null)) as {
    secure_url?: string;
    result?: string;
    error?: { message?: string };
  } | null;
  if (!response.ok)
    return fail(
      `Cloudinary ${action}`,
      `The photo service refused the request: ${body?.error?.message ?? `status ${response.status}`}.`,
      response.status,
    );
  return body ?? {};
}

export async function uploadProfilePhoto(
  token: string,
  imageData: string,
): Promise<PhotoResult> {
  const match = IMAGE_PATTERN.exec(imageData);
  if (!match || Buffer.byteLength(match[2], "base64") > 5_000_000)
    return {
      ok: false,
      error: "Choose a JPEG, PNG, or WebP image no larger than 5 MB.",
    };
  const keys = cloudinary();
  if (!keys)
    return fail(
      "upload",
      "Photo uploads aren't set up on this server yet. Ask an administrator.",
    );

  const id = await memberId(token);
  if (typeof id !== "string") return id;

  const params = {
    folder: FOLDER,
    overwrite: "true",
    public_id: `${id}-profile`,
    timestamp: String(Math.floor(Date.now() / 1000)),
  };
  const form = new FormData();
  form.set("file", imageData);
  form.set("api_key", keys.apiKey);
  form.set("signature", sign(params, keys.apiSecret));
  for (const [key, value] of Object.entries(params)) form.set(key, value);

  const uploaded = await callCloudinary("upload", keys.cloudName, form);
  if ("ok" in uploaded) return uploaded;
  if (!uploaded.secure_url)
    return fail(
      "Cloudinary upload",
      "The photo service did not return the uploaded photo.",
    );
  return saveReference(token, uploaded.secure_url);
}

export async function removeProfilePhoto(token: string): Promise<PhotoResult> {
  const keys = cloudinary();
  if (!keys)
    return fail(
      "removal",
      "Photo uploads aren't set up on this server yet. Ask an administrator.",
    );
  const id = await memberId(token);
  if (typeof id !== "string") return id;

  const params = {
    invalidate: "true",
    public_id: `${FOLDER}/${id}-profile`,
    timestamp: String(Math.floor(Date.now() / 1000)),
  };
  const form = new FormData();
  form.set("api_key", keys.apiKey);
  form.set("signature", sign(params, keys.apiSecret));
  for (const [key, value] of Object.entries(params)) form.set(key, value);

  const destroyed = await callCloudinary("destroy", keys.cloudName, form);
  if ("ok" in destroyed) return destroyed;
  return saveReference(token, null);
}
