"use server";

import { revokePushOnLogout } from "@/lib/push-session";
import { endSession } from "@/lib/session-server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";

const userIdSchema = z.uuid();
const localAdminOrigin = "http://acms.local";

function safeRegistrationReturnTo(value: FormDataEntryValue | null, userId: string) {
  const fallback = `/admin/registrations/${userId}`;
  if (typeof value !== "string") return fallback;
  try {
    const url = new URL(value, localAdminOrigin);
    const allowedPath =
      url.pathname === "/admin/registrations" ||
      url.pathname === `/admin/registrations/${userId}`;
    return url.origin === localAdminOrigin && allowedPath
      ? `${url.pathname}${url.search}`
      : fallback;
  } catch {
    return fallback;
  }
}

function feedbackUrl(
  returnTo: string,
  feedback: "success" | "error",
  message: string,
) {
  const url = new URL(returnTo, localAdminOrigin);
  url.searchParams.set("feedback", feedback);
  url.searchParams.set("message", message);
  return `${url.pathname}${url.search}`;
}

async function review(
  path: string,
  payload: Record<string, string | string[] | boolean>,
  method: "POST" | "DELETE" = "POST",
) {
  const token = (await cookies()).get("acms_admin_session")?.value;
  if (!token) {
    redirect("/admin/login");
  }
  const apiUrl = process.env.API_URL ?? "http://localhost:4000/api/v1";
  const response = await fetch(`${apiUrl}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(method === "POST" ? { "Content-Type": "application/json" } : {}),
    },
    ...(method === "POST" ? { body: JSON.stringify(payload) } : {}),
    cache: "no-store",
  });
  if (response.status === 401 || response.status === 403) {
    (await cookies()).delete("acms_admin_session");
    redirect("/admin/login");
  }
  if (!response.ok) {
    const body = (await response.json()) as { message?: string | string[] };
    if (Array.isArray(body.message)) return body.message.join(" ");
    return body.message ?? "The administrative action failed.";
  }
  revalidatePath("/admin/registrations");
  return null;
}

export async function sendVerificationReminder(formData: FormData) {
  const userId = userIdSchema.parse(formData.get("userId"));
  const returnTo = safeRegistrationReturnTo(formData.get("returnTo"), userId);
  const error = await review(
    `/admin/registrations/${userId}/send-verification-reminder`,
    {},
  );
  revalidatePath(`/admin/registrations/${userId}`);
  redirect(
    feedbackUrl(
      returnTo,
      error ? "error" : "success",
      error ?? "Verification reminder sent.",
    ),
  );
}

export async function approveRegistration(formData: FormData) {
  const userId = userIdSchema.parse(formData.get("userId"));
  const primaryDepartmentId = userIdSchema.parse(
    formData.get("primaryDepartmentId"),
  );
  const additionalDepartmentIds = z
    .array(userIdSchema)
    .parse(formData.getAll("additionalDepartmentIds"));
  const note = String(formData.get("note") ?? "").trim();
  const skipEmailVerification = formData.get("skipEmailVerification") === "on";
  const error = await review(`/admin/registrations/${userId}/approve`, {
    primaryDepartmentId,
    additionalDepartmentIds,
    ...(note ? { note } : {}),
    ...(skipEmailVerification ? { skipEmailVerification: true } : {}),
  });
  if (error) throw new Error(error);
}

export async function deleteRegistration(formData: FormData) {
  const userId = userIdSchema.parse(formData.get("userId"));
  if (formData.get("confirmDelete") !== "on") {
    throw new Error("Confirm that this registration should be deleted.");
  }
  // The detail page no longer exists afterwards, so always land on the list.
  const requested = safeRegistrationReturnTo(formData.get("returnTo"), userId);
  const returnTo = requested.startsWith(`/admin/registrations/${userId}`)
    ? "/admin/registrations"
    : requested;
  const error = await review(`/admin/registrations/${userId}`, {}, "DELETE");
  redirect(
    feedbackUrl(
      returnTo,
      error ? "error" : "success",
      error ?? "Registration deleted.",
    ),
  );
}

export async function rejectRegistration(formData: FormData) {
  const userId = userIdSchema.parse(formData.get("userId"));
  const reason = String(formData.get("reason") ?? "").trim();
  if (reason.length < 3) {
    throw new Error("Enter a rejection reason.");
  }
  const error = await review(`/admin/registrations/${userId}/reject`, { reason });
  if (error) throw new Error(error);
}

export async function suspendUser(formData: FormData) {
  const userId = userIdSchema.parse(formData.get("userId"));
  const reason = String(formData.get("reason") ?? "").trim();
  if (reason.length < 3) {
    throw new Error("Enter a suspension reason.");
  }
  const error = await review(`/admin/users/${userId}/suspend`, { reason });
  revalidatePath(`/admin/registrations/${userId}`);
  const memberId = formData.get("memberId");
  if (typeof memberId === "string") {
    const parsedMemberId = userIdSchema.parse(memberId);
    revalidatePath(`/admin/members/${parsedMemberId}`);
    redirect(
      `/admin/members/${parsedMemberId}?feedback=${error ? "error" : "success"}&message=${encodeURIComponent(error ?? "Member account suspended.")}`,
    );
  }
  if (error) throw new Error(error);
}

export async function reactivateUser(formData: FormData) {
  const userId = userIdSchema.parse(formData.get("userId"));
  const error = await review(`/admin/users/${userId}/reactivate`, {});
  revalidatePath(`/admin/registrations/${userId}`);
  const memberId = formData.get("memberId");
  if (typeof memberId === "string") {
    const parsedMemberId = userIdSchema.parse(memberId);
    revalidatePath(`/admin/members/${parsedMemberId}`);
    redirect(
      `/admin/members/${parsedMemberId}?feedback=${error ? "error" : "success"}&message=${encodeURIComponent(error ?? "Member account reactivated.")}`,
    );
  }
  if (error) throw new Error(error);
}

export async function adminLogout() {
  await revokePushOnLogout();
  await endSession("admin");
  redirect("/admin/login");
}
