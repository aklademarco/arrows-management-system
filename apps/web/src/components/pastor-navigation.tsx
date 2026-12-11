"use client";

import { FeedNavigationLink } from "./feed/feed-navigation-link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import {
  FiBarChart2,
  FiCalendar,
  FiGift,
  FiGrid,
  FiHeart,
  FiLayers,
  FiMessageCircle,
  FiMoreHorizontal,
  FiUsers,
  FiMessageSquare,
} from "react-icons/fi";

const primaryItems = [
  {
    href: "/pastor",
    label: "Overview",
    mobileLabel: "Home",
    icon: FiGrid,
  },
  {
    href: "/pastor/members",
    label: "Members",
    mobileLabel: "Members",
    icon: FiUsers,
  },
  {
    href: "/pastor/pastoral-care",
    label: "Pastoral Care",
    mobileLabel: "Care",
    icon: FiHeart,
  },
  {
    href: "/pastor/attendance",
    label: "Attendance",
    mobileLabel: "Attendance",
    icon: FiCalendar,
  },
];

const secondaryItems = [
  {
    href: "/pastor/birthdays",
    label: "Birthdays",
    icon: FiGift,
  },
  {
    href: "/pastor/feed",
    label: "Feed",
    icon: FiMessageSquare,
  },
  {
    href: "/pastor/notifications",
    label: "Notifications",
    icon: FiMessageCircle,
  },
  {
    href: "/pastor/reports",
    label: "Reports",
    icon: FiBarChart2,
  },
  {
    href: "/pastor/departments",
    label: "Departments",
    icon: FiLayers,
  },
  {
    href: "/pastor/messages",
    label: "Messages",
    icon: FiMessageCircle,
  },
];

const allItems = [...primaryItems, ...secondaryItems];

function isActive(pathname: string, href: string) {
  return href === "/pastor" ? pathname === href : pathname.startsWith(href);
}

export function PastorNavigation({ mobile = false }: { mobile?: boolean }) {
  const pathname = usePathname();
  const [moreOpen, setMoreOpen] = useState(false);

  if (!mobile) {
    return (
      <nav aria-label="Pastoral workspace" className="grid w-full gap-1">
        {allItems.map(({ href, label, icon: Icon }) => {
          const active = isActive(pathname, href);

          return (
            <FeedNavigationLink
              portal="pastor"
              aria-current={active ? "page" : undefined}
              className={`flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-semibold transition ${
                active
                  ? "bg-purple-100 text-purple-700"
                  : "text-slate-600 hover:bg-slate-100 hover:text-slate-950"
              }`}
              href={href}
              key={href}
            >
              <Icon aria-hidden="true" className="shrink-0 text-lg" />

              <span>{label}</span>
            </FeedNavigationLink>
          );
        })}
      </nav>
    );
  }

  const moreActive = secondaryItems.some((item) =>
    isActive(pathname, item.href),
  );

  return (
    <div className="relative">
      {moreOpen && (
        <>
          <button
            aria-label="Close more menu"
            className="fixed inset-0 bottom-20 z-40"
            onClick={() => setMoreOpen(false)}
            type="button"
          />

          <div className="absolute bottom-[calc(100%+12px)] right-0 z-50 w-64 overflow-hidden rounded-2xl border border-purple-100 bg-white p-2 shadow-2xl">
            <p className="px-3 py-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-400">
              More
            </p>

            <div className="grid gap-1">
              {secondaryItems.map(({ href, label, icon: Icon }) => {
                const active = isActive(pathname, href);

                return (
                  <FeedNavigationLink
                    portal="pastor"
                    className={`flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-semibold transition ${
                      active
                        ? "bg-purple-100 text-purple-700"
                        : "text-slate-600 hover:bg-slate-50"
                    }`}
                    href={href}
                    key={href}
                    onClick={() => setMoreOpen(false)}
                  >
                    <span
                      className={`grid size-9 place-items-center rounded-xl ${
                        active
                          ? "bg-white text-purple-700"
                          : "bg-slate-100 text-slate-500"
                      }`}
                    >
                      <Icon aria-hidden="true" />
                    </span>

                    {label}
                  </FeedNavigationLink>
                );
              })}
            </div>
          </div>
        </>
      )}

      <nav
        aria-label="Pastoral mobile navigation"
        className="grid grid-cols-5 gap-1"
      >
        {primaryItems.map(({ href, mobileLabel, icon: Icon }) => {
          const active = isActive(pathname, href);

          return (
            <FeedNavigationLink
              portal="pastor"
              aria-current={active ? "page" : undefined}
              className={`flex min-h-16 flex-col items-center justify-center gap-1 rounded-xl text-[10px] font-semibold transition ${
                active ? "text-purple-700" : "text-slate-500"
              }`}
              href={href}
              key={href}
              onClick={() => setMoreOpen(false)}
            >
              <Icon aria-hidden="true" className="text-xl" />

              <span>{mobileLabel}</span>
            </FeedNavigationLink>
          );
        })}

        <button
          aria-expanded={moreOpen}
          aria-label="More navigation options"
          className={`flex min-h-16 flex-col items-center justify-center gap-1 rounded-xl text-[10px] font-semibold transition ${
            moreActive || moreOpen ? "text-purple-700" : "text-slate-500"
          }`}
          onClick={() => setMoreOpen((open) => !open)}
          type="button"
        >
          <FiMoreHorizontal aria-hidden="true" className="text-xl" />

          <span>More</span>
        </button>
      </nav>
    </div>
  );
}
