"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { uploadImage } from "@/lib/media-upload";

const schema = z.object({
  eventId: z.uuid(),
  templateId: z.uuid().optional(),
  preacherName: z.string().trim().max(180).optional(),
  sermonTitle: z.string().trim().max(255).optional(),
  imageData: z.string().startsWith("data:image/").optional(),
});

export async function generateEventLiturgy(input: z.infer<typeof schema>) {
  const data = schema.parse(input);
  const token = (await cookies()).get("acms_admin_session")?.value;
  if (!token) redirect("/admin/login");
  const apiUrl = process.env.API_URL ?? "http://localhost:4000/api/v1";
  let preacherImageUrl: string | undefined;
  let preacherImagePublicId: string | undefined;
  if (data.imageData) {
    const match = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(data.imageData);
    if (!match || Buffer.byteLength(match[2], "base64") > 5_000_000) throw new Error("Choose a JPEG, PNG, or WebP image no larger than 5 MB.");
    // This endpoint checks the live administrator role and scopes the event to
    // that administrator's church before anything is uploaded.
    const eventResponse = await fetch(`${apiUrl}/events/${data.eventId}`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
    });
    if (eventResponse.status === 401 || eventResponse.status === 403) redirect("/admin/login");
    if (eventResponse.status === 404) throw new Error("Event not found.");
    if (!eventResponse.ok) throw new Error("Unable to verify your preacher image upload permissions. Try again shortly.");
    const event = z.object({
      success: z.literal(true),
      data: z.object({ id: z.literal(data.eventId) }),
    }).safeParse(await eventResponse.json().catch(() => null));
    if (!event.success) throw new Error("Unable to verify access to this event.");
    const uploaded = await uploadImage({ token, dataUrl: data.imageData, purpose: "PREACHER_IMAGE" });
    if (!uploaded.ok) {
      if (uploaded.signedOut) redirect("/admin/login");
      throw new Error(uploaded.error);
    }
    preacherImageUrl = uploaded.url;
    preacherImagePublicId = uploaded.key;
  }
  const response = await fetch(`${apiUrl}/liturgies/events/${data.eventId}/generate`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      templateId: data.templateId,
      preacherName: data.preacherName || undefined,
      sermonTitle: data.sermonTitle || undefined,
      preacherImageUrl,
      preacherImagePublicId,
    }),
    cache: "no-store",
  });
  if (response.status === 401 || response.status === 403) redirect("/admin/login");
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { message?: string | string[] } | null;
    throw new Error(Array.isArray(body?.message) ? body.message.join(" ") : body?.message ?? "Event liturgy could not be generated.");
  }
  revalidatePath(`/admin/events/${data.eventId}`);
}

export async function assignServiceDuty(_previous: { message: string; success: boolean }, formData: FormData) {
  const result = z.object({ eventId: z.uuid(), itemId: z.uuid(), memberId: z.union([z.uuid(), z.literal("")]) })
    .safeParse(Object.fromEntries(formData));
  if (!result.success) return { success: false, message: "Choose a valid member." };
  const token = (await cookies()).get("acms_admin_session")?.value;
  if (!token) return { success: false, message: "Sign in again to assign this duty." };
  try {
    const response = await fetch(`${process.env.API_URL ?? "http://localhost:4000/api/v1"}/liturgies/items/${result.data.itemId}/assignment`, {
      method: "PUT", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ memberId: result.data.memberId || null }), cache: "no-store",
    });
    if (!response.ok) return { success: false, message: "The duty could not be assigned. Check that the member is eligible and the duty is still pending." };
    revalidatePath(`/admin/events/${result.data.eventId}`);
    return { success: true, message: "Assignment saved and affected members notified." };
  } catch { return { success: false, message: "The assignment service is unavailable. Please try again." }; }
}
