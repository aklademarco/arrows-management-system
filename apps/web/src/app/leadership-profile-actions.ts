"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import {
  removeProfilePhoto,
  uploadProfilePhoto,
  type PhotoResult,
} from "@/lib/profile-photo";

export type ProfileWorkspace = "leader" | "pastor";

const profileSchema = z.object({
  firstName: z.string().trim().min(1).max(100),
  lastName: z.string().trim().min(1).max(100),
  otherNames: z.string().trim().max(150).nullable(),
  dateOfBirth: z.string().min(1, "Enter your date of birth."),
  homeAddress: z.string().trim().max(300).nullable(),
  closestLandmark: z.string().trim().max(200).nullable(),
  occupation: z.string().trim().max(120, "Occupation is too long.").nullable(),
  phone: z.string().trim().max(30).nullable(),
  directoryBio: z.string().trim().max(300).nullable(),
  directoryVisible: z.boolean(),
  directoryPhoneVisible: z.boolean(),
  skills: z.array(z.string().trim().min(1).max(40)).max(12),
});

function getSessionCookie(workspace: ProfileWorkspace) {
  return workspace === "pastor" ? "acms_pastor_session" : "acms_leader_session";
}

function getProfilePath(workspace: ProfileWorkspace) {
  return `/${workspace}/profile`;
}

async function getSessionToken(workspace: ProfileWorkspace) {
  const token = (await cookies()).get(getSessionCookie(workspace))?.value;

  if (!token) {
    redirect("/login");
  }

  return token;
}

export async function updateLeadershipProfile(
  workspace: ProfileWorkspace,
  formData: FormData,
) {
  const optionalValue = (name: string) => {
    const value = String(formData.get(name) ?? "").trim();

    return value || null;
  };

  const result = profileSchema.safeParse({
    firstName: String(formData.get("firstName") ?? ""),
    lastName: String(formData.get("lastName") ?? ""),
    otherNames: optionalValue("otherNames"),
    dateOfBirth: String(formData.get("dateOfBirth") ?? ""),
    homeAddress: optionalValue("homeAddress"),
    closestLandmark: optionalValue("closestLandmark"),
    occupation: optionalValue("occupation"),
    phone: optionalValue("phone"),
    directoryBio: optionalValue("directoryBio"),

    directoryVisible: formData.get("directoryVisible") === "on",

    directoryPhoneVisible: formData.get("directoryPhoneVisible") === "on",

    skills: String(formData.get("skills") ?? "")
      .split(",")
      .map((skill) => skill.trim())
      .filter(Boolean),
  });

  if (!result.success) {
    throw new Error(
      result.error.issues[0]?.message ?? "Check the profile details.",
    );
  }

  const token = await getSessionToken(workspace);

  const apiUrl = process.env.API_URL ?? "http://localhost:4000/api/v1";

  const response = await fetch(`${apiUrl}/members/me`, {
    method: "PATCH",

    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },

    body: JSON.stringify(result.data),

    cache: "no-store",
  });

  if (response.status === 401 || response.status === 403) {
    redirect("/login");
  }

  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as {
      message?: string | string[];
    } | null;

    const message = Array.isArray(body?.message)
      ? body.message.join(" ")
      : body?.message;

    throw new Error(message ?? "Your profile could not be updated.");
  }

  revalidatePath(`/${workspace}`, "layout");
  revalidatePath(getProfilePath(workspace));

  redirect(`${getProfilePath(workspace)}?updated=1`);
}

export async function uploadLeadershipPhoto(
  workspace: ProfileWorkspace,
  imageData: string,
): Promise<PhotoResult> {
  const result = await uploadProfilePhoto(
    await getSessionToken(workspace),
    imageData,
  );
  if (!result.ok && result.signedOut) redirect("/login");
  if (result.ok) {
    revalidatePath(`/${workspace}`, "layout");
    revalidatePath(getProfilePath(workspace));
  }
  return result;
}

export async function removeLeadershipPhoto(
  workspace: ProfileWorkspace,
): Promise<PhotoResult> {
  const result = await removeProfilePhoto(await getSessionToken(workspace));
  if (!result.ok && result.signedOut) redirect("/login");
  if (result.ok) {
    revalidatePath(`/${workspace}`, "layout");
    revalidatePath(getProfilePath(workspace));
  }
  return result;
}
