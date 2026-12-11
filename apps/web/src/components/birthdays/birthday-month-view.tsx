import Link from "next/link";
import { FiChevronLeft, FiChevronRight, FiGift } from "react-icons/fi";

import { Avatar } from "@/components/feed/avatar";
import type { BirthdayMonth, WishResult } from "@/lib/birthdays";

import { BirthdayWishButton } from "./birthday-wish-button";
import {
  formatBirthdayDay,
  formatBirthdayMonth,
  fullName,
  shiftMonth,
} from "./birthday-format";

/** Month of birthdays grouped by day, with wishes on the day itself. */
export function BirthdayMonthView({
  data,
  basePath,
  sendWish,
}: {
  data: BirthdayMonth;
  basePath: string;
  sendWish: (memberId: string, message: string) => Promise<WishResult>;
}) {
  const days = new Map<string, BirthdayMonth["celebrants"]>();
  for (const person of data.celebrants) {
    days.set(person.celebrationDate, [
      ...(days.get(person.celebrationDate) ?? []),
      person,
    ]);
  }

  return (
    <main className="min-h-screen px-4 py-6 sm:px-6 lg:px-10">
      <div className="mx-auto max-w-2xl">
        <header>
          <h1 className="text-3xl font-bold tracking-[-0.04em]">Birthdays</h1>
          <p className="mt-1 text-sm text-slate-500">
            {data.scope === "CHURCH"
              ? "Everyone in the church."
              : "Members of the departments you lead."}{" "}
            You can send a wish on the day.
          </p>
        </header>

        <nav
          aria-label="Choose month"
          className="mt-6 flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-2"
        >
          <Link
            aria-label="Previous month"
            className="grid size-10 place-items-center rounded-xl hover:bg-slate-100"
            href={`${basePath}?month=${shiftMonth(data.month, -1)}`}
          >
            <FiChevronLeft />
          </Link>
          <p className="font-semibold">{formatBirthdayMonth(data.month)}</p>
          <Link
            aria-label="Next month"
            className="grid size-10 place-items-center rounded-xl hover:bg-slate-100"
            href={`${basePath}?month=${shiftMonth(data.month, 1)}`}
          >
            <FiChevronRight />
          </Link>
        </nav>

        {days.size === 0 ? (
          <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-8 text-center">
            <FiGift aria-hidden className="mx-auto text-2xl text-slate-400" />
            <p className="mt-3 font-semibold">No birthdays this month</p>
          </div>
        ) : (
          <ol className="mt-6 grid gap-5">
            {[...days.entries()].map(([date, people]) => {
              const isToday = date === data.today;
              const isPast = date < data.today;
              return (
                <li key={date}>
                  <h2
                    className={`mb-2 text-xs font-semibold uppercase tracking-[0.14em] ${isToday ? "text-black" : "text-slate-400"}`}
                  >
                    {isToday ? "Today 🎉" : formatBirthdayDay(date)}
                  </h2>
                  <ul
                    className={`divide-y divide-slate-100 overflow-hidden rounded-2xl border bg-white ${isToday ? "border-black" : "border-slate-200"} ${isPast ? "opacity-60" : ""}`}
                  >
                    {people.map((person) => (
                      <li
                        className="flex items-center gap-3 px-4 py-3"
                        key={person.memberId}
                      >
                        <Avatar
                          name={fullName(person)}
                          photoUrl={person.profilePhotoUrl}
                        />
                        <p className="min-w-0 flex-1 truncate font-semibold">
                          {fullName(person)}
                          {person.isSelf ? (
                            <span className="ml-1 font-medium text-slate-400">
                              (you)
                            </span>
                          ) : null}
                        </p>
                        {isToday && !person.isSelf ? (
                          <BirthdayWishButton
                            firstName={person.firstName}
                            memberId={person.memberId}
                            sendWish={sendWish}
                            wishSent={person.wishSentAt !== null}
                          />
                        ) : null}
                      </li>
                    ))}
                  </ul>
                </li>
              );
            })}
          </ol>
        )}
      </div>
    </main>
  );
}
