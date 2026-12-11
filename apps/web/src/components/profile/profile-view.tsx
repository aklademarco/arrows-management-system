import Link from "next/link";
import type { ReactNode } from "react";
import {
  FiArrowLeft,
  FiBriefcase,
  FiCalendar,
  FiCheck,
  FiCheckCircle,
  FiClock,
  FiGift,
  FiLock,
  FiMinus,
  FiUsers,
  FiX,
} from "react-icons/fi";

import { ThemeSetting } from "@/components/theme-setting";
import {
  formatBirthday,
  formatJoined,
  formatServiceDate,
  profileStats,
  type OwnProfile,
  type ProfileAttendance,
} from "@/lib/own-profile";

import { ProfileAvatarImage } from "./profile-avatar-image";

export type ProfileTab = "activity" | "about";

export function profileTab(value: string | undefined): ProfileTab {
  return value === "about" ? "about" : "activity";
}

const STATUS: Record<string, { label: string; icon: ReactNode; tone: string }> =
  {
    EARLY: { label: "Early", icon: <FiCheck />, tone: "bg-emerald-600" },
    ON_TIME: { label: "On time", icon: <FiCheck />, tone: "bg-emerald-600" },
    LATE: { label: "Late", icon: <FiClock />, tone: "bg-amber-500" },
    ABSENT: { label: "Absent", icon: <FiX />, tone: "bg-slate-400" },
    EXCUSED: { label: "Excused", icon: <FiMinus />, tone: "bg-sky-600" },
  };

const compact = new Intl.NumberFormat("en", { notation: "compact" });

/**
 * A social-app style profile (banner, overlapping avatar, name, bio, a line of
 * details, counts, then tabs), shared by the member, leader and pastor portals.
 */
export function ProfileView({
  profile,
  roleLabel,
  attendance,
  basePath,
  backHref,
  tab,
  updated,
  moreLinks,
}: {
  profile: OwnProfile;
  roleLabel: string;
  attendance: ProfileAttendance[];
  /** The profile page path, e.g. /member/profile. */
  basePath: string;
  backHref: string;
  tab: ProfileTab;
  updated: boolean;
  /** Extra navigation shown at the end of the About tab on phones. */
  moreLinks?: ReactNode;
}) {
  const name = `${profile.firstName} ${profile.lastName}`;
  const stats = profileStats(attendance);
  const details = [
    profile.occupation
      ? { icon: <FiBriefcase />, text: profile.occupation }
      : null,
    profile.departments?.length
      ? { icon: <FiUsers />, text: profile.departments.join(" · ") }
      : null,
    profile.dateOfBirth
      ? {
          icon: <FiGift />,
          text: `Birthday ${formatBirthday(profile.dateOfBirth)}`,
        }
      : null,
    profile.joinedAt
      ? { icon: <FiCalendar />, text: formatJoined(profile.joinedAt) }
      : null,
  ].filter((detail) => detail !== null);

  return (
    <main className="mx-auto min-h-screen w-full max-w-[600px] bg-white pb-24 text-slate-900 sm:border-x sm:border-slate-200 lg:pb-8">
      <header className="sticky top-0 z-20 flex h-[53px] items-center gap-6 bg-white/90 px-2 backdrop-blur-md">
        <Link
          aria-label="Back"
          className="grid size-9 place-items-center rounded-full text-xl hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-black"
          href={backHref}
        >
          <FiArrowLeft aria-hidden />
        </Link>
        <div className="min-w-0">
          <h1 className="truncate text-xl font-bold leading-6">{name}</h1>
          <p className="text-[13px] text-slate-500">
            {stats.attended} {stats.attended === 1 ? "service" : "services"}
          </p>
        </div>
      </header>

      {/* Banner: a calm brand gradient (no banner uploads yet). */}
      <div
        aria-hidden
        className="aspect-[3/1] max-h-[200px] w-full bg-[linear-gradient(135deg,#1c1726_0%,#3b1d5a_55%,#6b21a8_100%)]"
      />

      <section className="px-4">
        <div className="flex items-start justify-between">
          <div className="-mt-[42px] sm:-mt-[67px]">
            <ProfileAvatarImage
              name={name}
              photoUrl={profile.profilePhotoUrl}
            />
          </div>
          <Link
            className="mt-3 inline-flex h-9 items-center rounded-full border border-slate-300 bg-white px-4 text-[15px] font-semibold text-slate-900 transition hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black"
            href={`${basePath}?edit=1`}
          >
            Edit profile
          </Link>
        </div>

        <h2 className="mt-3 text-xl font-bold leading-6">{name}</h2>
        <p className="text-[15px] text-slate-500">
          {roleLabel}
          {profile.otherNames ? ` · ${profile.otherNames}` : ""}
        </p>

        {updated ? (
          <p
            className="mt-3 flex items-center gap-2 rounded-xl bg-emerald-500/10 px-3 py-2 text-sm font-semibold text-emerald-700"
            role="status"
          >
            <FiCheckCircle aria-hidden /> Profile updated.
          </p>
        ) : null}

        {profile.directoryBio ? (
          <p className="mt-3 whitespace-pre-line break-words text-[15px] leading-5 text-slate-900">
            {profile.directoryBio}
          </p>
        ) : (
          <Link
            className="mt-3 block text-[15px] text-slate-500 hover:underline"
            href={`${basePath}?edit=1`}
          >
            Add a short introduction so your church family can know you.
          </Link>
        )}

        {details.length ? (
          <ul className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-[15px] text-slate-500">
            {details.map((detail) => (
              <li className="flex min-w-0 items-center gap-1" key={detail.text}>
                <span aria-hidden className="shrink-0">
                  {detail.icon}
                </span>
                <span className="truncate">{detail.text}</span>
              </li>
            ))}
          </ul>
        ) : null}

        <p className="mt-3 flex flex-wrap gap-x-5 text-[15px] text-slate-500">
          <span>
            <b className="font-semibold text-slate-900">
              {compact.format(stats.attended)}
            </b>{" "}
            Services
          </span>
          <span>
            <b className="font-semibold text-slate-900">
              {compact.format(stats.points)}
            </b>{" "}
            Points
          </span>
          <span>
            <b className="font-semibold text-slate-900">{profile.skills.length}</b>{" "}
            Skills
          </span>
        </p>
      </section>

      <nav
        aria-label="Profile sections"
        className="mt-3 flex border-b border-slate-200"
      >
        <TabLink active={tab === "activity"} href={basePath}>
          Activity
        </TabLink>
        <TabLink active={tab === "about"} href={`${basePath}?tab=about`}>
          About
        </TabLink>
      </nav>

      {tab === "activity" ? (
        <ActivityList attendance={attendance} />
      ) : (
        <AboutPanel moreLinks={moreLinks} profile={profile} />
      )}
    </main>
  );
}

function TabLink({
  active,
  href,
  children,
}: {
  active: boolean;
  href: string;
  children: ReactNode;
}) {
  return (
    <Link
      aria-current={active ? "page" : undefined}
      className={`relative flex h-[53px] flex-1 items-center justify-center text-[15px] transition hover:bg-slate-100 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-black ${
        active ? "font-semibold text-slate-900" : "font-medium text-slate-500"
      }`}
      href={href}
      scroll={false}
    >
      {children}
      {active ? (
        <span
          aria-hidden
          className="profile-tab-indicator absolute bottom-0 h-1 w-14 rounded-full bg-black"
        />
      ) : null}
    </Link>
  );
}

function ActivityList({ attendance }: { attendance: ProfileAttendance[] }) {
  if (attendance.length === 0)
    return (
      <section className="px-8 py-12">
        <h3 className="text-[31px] font-bold leading-9 tracking-tight">
          No services yet
        </h3>
        <p className="mt-2 text-[15px] text-slate-500">
          When you check in at a service, it shows up here with the points you
          earned.
        </p>
      </section>
    );
  return (
    <ul>
      {attendance.map((row) => {
        const status = STATUS[row.status] ?? {
          label: row.status,
          icon: <FiCheck />,
          tone: "bg-slate-400",
        };
        return (
          <li
            className="flex items-center gap-3 border-b border-slate-200 px-4 py-3"
            key={row.id}
          >
            <span
              aria-hidden
              className={`grid size-10 shrink-0 place-items-center rounded-full text-lg text-white ${status.tone}`}
            >
              {status.icon}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[15px] font-semibold">{row.eventName}</p>
              <p className="text-[13px] text-slate-500">
                {status.label} · {formatServiceDate(row.eventStartsAt)}
              </p>
            </div>
            {row.pointsAwarded ? (
              <span className="shrink-0 text-[15px] font-semibold tabular-nums">
                +{row.pointsAwarded}
              </span>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}

function AboutPanel({
  profile,
  moreLinks,
}: {
  profile: OwnProfile;
  moreLinks?: ReactNode;
}) {
  const place = [profile.homeAddress, profile.closestLandmark]
    .filter(Boolean)
    .join(" · ");
  return (
    <div>
      {profile.skills.length ? (
        <AboutSection title="Skills">
          <ul className="flex flex-wrap gap-2">
            {profile.skills.map((skill) => (
              <li
                className="rounded-full border border-slate-300 px-3 py-1 text-sm font-medium"
                key={skill}
              >
                {skill}
              </li>
            ))}
          </ul>
        </AboutSection>
      ) : null}

      <AboutSection
        note="Only you and church leadership can see these."
        title="Contact"
      >
        <dl className="space-y-2 text-[15px]">
          <AboutRow label="Email" value={profile.email} />
          <AboutRow label="Phone" value={profile.phone || "Not added"} />
          <AboutRow label="Home" value={place || "Not added"} />
        </dl>
      </AboutSection>

      <AboutSection title="Church directory">
        <dl className="space-y-2 text-[15px]">
          <AboutRow
            label="Profile"
            value={profile.directoryVisible ? "Visible" : "Hidden"}
          />
          <AboutRow
            label="Phone number"
            value={profile.directoryPhoneVisible ? "Visible" : "Hidden"}
          />
        </dl>
      </AboutSection>

      <div className="border-b border-slate-200 py-2">
        <ThemeSetting />
      </div>

      {moreLinks}
    </div>
  );
}

function AboutSection({
  title,
  note,
  children,
}: {
  title: string;
  note?: string;
  children: ReactNode;
}) {
  return (
    <section className="border-b border-slate-200 px-4 py-4">
      <h3 className="text-[17px] font-semibold">{title}</h3>
      {note ? (
        <p className="mb-3 mt-0.5 flex items-center gap-1.5 text-[13px] text-slate-500">
          <FiLock aria-hidden /> {note}
        </p>
      ) : (
        <div className="mb-3" />
      )}
      {children}
    </section>
  );
}

function AboutRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="text-slate-500">{label}</dt>
      <dd className="min-w-0 break-words text-right font-medium">{value}</dd>
    </div>
  );
}
