import { BirthdayMonthView } from "@/components/birthdays/birthday-month-view";
import type { BirthdayMonth } from "@/lib/birthdays";

import { getPastorResource } from "../pastor-api";
import { sendPastorBirthdayWish } from "./actions";

export default async function PastorBirthdaysPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string }>;
}) {
  const { month } = await searchParams;
  const query =
    month && /^\d{4}-(0[1-9]|1[0-2])$/.test(month) ? `?month=${month}` : "";
  const data = await getPastorResource<BirthdayMonth>(`/birthdays${query}`);

  return (
    <BirthdayMonthView
      basePath="/pastor/birthdays"
      data={data}
      sendWish={sendPastorBirthdayWish}
    />
  );
}
