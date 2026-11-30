import Link from "next/link";
import type { ReactNode } from "react";
import {
  FiBell,
  FiChevronRight,
  FiFileText,
  FiHeart,
  FiImage,
} from "react-icons/fi";

import { ProfileEditForm } from "@/components/profile/profile-edit-form";
import { ProfileView, profileTab } from "@/components/profile/profile-view";
import type { OwnProfile, ProfileAttendance } from "@/lib/own-profile";

import { getMemberProfile, getMemberResource } from "../member-api";
import {
  removeMemberPhoto,
  updateOwnProfile,
  uploadMemberPhoto,
} from "../profile-actions";

export default async function MemberProfilePage({
  searchParams,
}: {
  searchParams: Promise<{ edit?: string; updated?: string; tab?: string }>;
}) {
  const parameters = await searchParams;
  const [member, attendance] = await Promise.all([
    getMemberProfile<OwnProfile>(),
    getMemberResource<ProfileAttendance[]>("/attendance/me"),
  ]);

  if (parameters.edit === "1")
    return (
      <ProfileEditForm
        closeHref="/member/profile"
        profile={member}
        removePhotoAction={removeMemberPhoto}
        saveAction={updateOwnProfile}
        uploadPhotoAction={uploadMemberPhoto}
      />
    );

  return (
    <ProfileView
      attendance={attendance}
      backHref="/member"
      basePath="/member/profile"
      moreLinks={
        // The bottom bar has no room for these on phones.
        <nav aria-label="More member pages" className="lg:hidden">
          <MoreLink
            href="/member/absences"
            icon={<FiFileText />}
            label="Absences"
          />
          <MoreLink
            href="/member/media-hub"
            icon={<FiImage />}
            label="Media hub"
          />
          <MoreLink
            href="/member/care"
            icon={<FiHeart />}
            label="Pastoral care"
          />
          <MoreLink
            href="/member/notifications"
            icon={<FiBell />}
            label="Notifications"
          />
        </nav>
      }
      profile={member}
      roleLabel="Member"
      tab={profileTab(parameters.tab)}
      updated={parameters.updated === "1"}
    />
  );
}

function MoreLink({
  href,
  icon,
  label,
}: {
  href: string;
  icon: ReactNode;
  label: string;
}) {
  return (
    <Link
      className="flex min-h-14 items-center gap-4 border-b border-slate-200 px-4 text-[15px] font-semibold hover:bg-slate-50"
      href={href}
    >
      <span aria-hidden className="text-xl text-slate-700">
        {icon}
      </span>
      <span className="flex-1">{label}</span>
      <FiChevronRight aria-hidden className="text-slate-400" />
    </Link>
  );
}
