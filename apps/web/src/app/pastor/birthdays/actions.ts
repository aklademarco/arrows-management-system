"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { postBirthdayWish, type WishResult } from "@/lib/birthdays";

export async function sendPastorBirthdayWish(
  memberId: string,
  message: string,
): Promise<WishResult> {
  const token = (await cookies()).get("acms_pastor_session")?.value;
  const result = await postBirthdayWish(token, memberId, message);
  if (result === "unauthenticated") redirect("/login");
  if (result.status === "success") {
    revalidatePath("/pastor/birthdays");
    revalidatePath("/pastor");
  }
  return result;
}
