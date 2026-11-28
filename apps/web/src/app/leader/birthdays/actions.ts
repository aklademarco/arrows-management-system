"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { postBirthdayWish, type WishResult } from "@/lib/birthdays";

export async function sendLeaderBirthdayWish(
  memberId: string,
  message: string,
): Promise<WishResult> {
  const token = (await cookies()).get("acms_leader_session")?.value;
  const result = await postBirthdayWish(token, memberId, message);
  if (result === "unauthenticated") redirect("/login");
  if (result.status === "success") {
    revalidatePath("/leader/birthdays");
    revalidatePath("/leader");
  }
  return result;
}
