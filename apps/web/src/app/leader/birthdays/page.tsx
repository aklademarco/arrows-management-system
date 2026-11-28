import { BirthdayMonthView } from "@/components/birthdays/birthday-month-view";
import type { BirthdayMonth } from "@/lib/birthdays";

import { getLeaderResource } from "../leader-api";
import { sendLeaderBirthdayWish } from "./actions";

export default async function LeaderBirthdaysPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string }>;
}) {
  const { month } = await searchParams;
  const query =
    month && /^\d{4}-(0[1-9]|1[0-2])$/.test(month) ? `?month=${month}` : "";
  const data = await getLeaderResource<BirthdayMonth>(`/birthdays${query}`);

  return (
    <BirthdayMonthView
      basePath="/leader/birthdays"
      data={data}
      sendWish={sendLeaderBirthdayWish}
    />
  );
}
