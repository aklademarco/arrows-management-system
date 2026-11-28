"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { uploadImage } from "@/lib/media-upload";

const flyerSchema = z.object({
  title: z.string().trim().min(1).max(180),
  instructions: z.string().trim().max(2000).optional(),
  deadlineAt: z.string().optional(),
  imageData: z.string().startsWith("data:image/"),
  fileName: z.string().max(255),
  mimeType: z.enum(["image/jpeg", "image/png", "image/webp"]),
});

export async function sendPublicityFlyer(input: z.infer<typeof flyerSchema>) {
  const data = flyerSchema.parse(input);
  const cookieStore = await cookies();
  const token = cookieStore.get("acms_leader_session")?.value ?? cookieStore.get("acms_member_session")?.value;
  if (!token) redirect("/login");
  const apiUrl = process.env.API_URL ?? "http://localhost:4000/api/v1";
  // A cookie's presence is not proof of access. Check the current API-backed
  // permission before uploading anything.
  const accessResponse = await fetch(`${apiUrl}/ministry-content`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
  });
  if (accessResponse.status === 401 || accessResponse.status === 403) redirect("/login");
  if (!accessResponse.ok) throw new Error("Unable to verify your flyer upload permissions. Try again shortly.");
  const access = z.object({
    success: z.literal(true),
    data: z.object({
      canSubmitFlyer: z.literal(true),
      mediaDepartment: z.object({ id: z.uuid() }),
    }),
  }).safeParse(await accessResponse.json().catch(() => null));
  if (!access.success) throw new Error("An active Publicity leadership assignment and Media department are required to send flyers.");
  const uploaded = await uploadImage({ token, dataUrl: data.imageData, purpose: "PUBLICITY_FLYER" });
  if (!uploaded.ok) {
    if (uploaded.signedOut) redirect("/login");
    throw new Error(uploaded.error);
  }
  const response = await fetch(`${apiUrl}/ministry-content/publicity-flyers`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      title: data.title,
      instructions: data.instructions || undefined,
      deadlineAt: data.deadlineAt ? new Date(data.deadlineAt).toISOString() : undefined,
      cloudinaryUrl: uploaded.url,
      cloudinaryPublicId: uploaded.key,
      fileName: data.fileName,
      mimeType: data.mimeType,
    }),
    cache: "no-store",
  });
  if (response.status === 401 || response.status === 403) redirect("/login");
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { message?: string | string[] } | null;
    throw new Error(Array.isArray(body?.message) ? body.message.join(" ") : body?.message ?? "Flyer could not be sent.");
  }
  revalidatePath("/member/media-hub");
  revalidatePath("/member", "layout");
  revalidatePath("/leader/ministry");
}

export async function updateMinistryWorkStatus(formData: FormData) {
  const contentId = z.uuid().parse(formData.get("contentId"));
  const action = z.enum(["ACKNOWLEDGE", "COMPLETE"]).parse(formData.get("action"));
  const cookieStore = await cookies();
  const token = cookieStore.get("acms_leader_session")?.value ?? cookieStore.get("acms_member_session")?.value;
  if (!token) redirect("/login");
  const response = await fetch(`${process.env.API_URL ?? "http://localhost:4000/api/v1"}/ministry-content/${contentId}/status`, {
    method: "PATCH",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ action }),
    cache: "no-store",
  });
  if (response.status === 401 || response.status === 403) redirect("/login");
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { message?: string | string[] } | null;
    throw new Error(Array.isArray(body?.message) ? body.message.join(" ") : body?.message ?? "The work item could not be updated.");
  }
  revalidatePath("/member/media-hub");
  revalidatePath("/leader/ministry");
  revalidatePath("/leader", "layout");
}
