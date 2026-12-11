import Link from "next/link";
import { FiArrowUpRight, FiGift } from "react-icons/fi";

import { Avatar } from "@/components/feed/avatar";
import type { BirthdayMonth } from "@/lib/birthdays";

import { formatBirthdayDay, fullName } from "./birthday-format";

/** Dashboard summary: today's celebrants first, then the rest of the month. */
export function BirthdayDashboardCard({
  data,
  href,
  className = "",
}: {
  data: BirthdayMonth;
  href: string;
  className?: string;
}) {
  const today = data.celebrants.filter((person) => person.isToday);
  const upcoming = data.celebrants.filter(
    (person) => person.celebrationDate > data.today,
  );

  return (
    <article className={`p-6 ${className}`}>
      <div className="flex items-center justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.15em] text-slate-500">
            Birthdays
          </p>
          <h2 className="mt-1 text-xl font-bold">
            {data.celebrants.length} this month
          </h2>
        </div>
        <FiGift aria-hidden className="text-xl" />
      </div>

      {today.length > 0 ? (
        <Link
          className="mt-4 flex items-center gap-3 rounded-2xl bg-black p-4 text-white"
          href={href}
        >
          <span className="text-2xl" aria-hidden>
            🎂
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-xs font-semibold text-white/70">Today</span>
            <span className="block truncate font-semibold">
              {today.map(fullName).join(", ")}
            </span>
          </span>
          <span className="shrink-0 text-xs font-semibold">Send wish</span>
        </Link>
      ) : null}

      {upcoming.length > 0 ? (
        <ul className="mt-3 grid gap-1">
          {upcoming.slice(0, 4).map((person) => (
            <li className="flex items-center gap-3 py-2" key={person.memberId}>
              <Avatar
                name={fullName(person)}
                photoUrl={person.profilePhotoUrl}
                size="sm"
              />
              <span className="min-w-0 flex-1 truncate text-sm font-semibold">
                {fullName(person)}
              </span>
              <span className="text-xs font-semibold text-slate-500">
                {formatBirthdayDay(person.celebrationDate)}
              </span>
            </li>
          ))}
        </ul>
      ) : today.length === 0 ? (
        <p className="mt-4 text-sm text-slate-500">
          No more birthdays this month.
        </p>
      ) : null}

      <Link
        className="mt-3 inline-flex items-center gap-1 text-sm font-semibold"
        href={href}
      >
        See all birthdays <FiArrowUpRight aria-hidden />
      </Link>
    </article>
  );
}
