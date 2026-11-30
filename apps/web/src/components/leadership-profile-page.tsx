import {
  removeLeadershipPhoto,
  updateLeadershipProfile,
  uploadLeadershipPhoto,
  type ProfileWorkspace,
} from "@/app/leadership-profile-actions";
import { ProfileEditForm } from "@/components/profile/profile-edit-form";
import {
  ProfileView,
  type ProfileTab,
} from "@/components/profile/profile-view";
import type { OwnProfile, ProfileAttendance } from "@/lib/own-profile";

export type LeadershipProfile = OwnProfile;

/** The leader and pastor profile, using the shared social-style layout. */
export function LeadershipProfilePage({
  profile,
  attendance,
  workspace,
  edit,
  updated,
  tab,
}: {
  profile: LeadershipProfile;
  attendance: ProfileAttendance[];
  workspace: ProfileWorkspace;
  edit: boolean;
  updated: boolean;
  tab: ProfileTab;
}) {
  const basePath = `/${workspace}/profile`;

  if (edit)
    return (
      <ProfileEditForm
        closeHref={basePath}
        profile={profile}
        removePhotoAction={removeLeadershipPhoto.bind(null, workspace)}
        saveAction={updateLeadershipProfile.bind(null, workspace)}
        uploadPhotoAction={uploadLeadershipPhoto.bind(null, workspace)}
      />
    );

  return (
    <ProfileView
      attendance={attendance}
      backHref={`/${workspace}`}
      basePath={basePath}
      profile={profile}
      roleLabel={workspace === "pastor" ? "Pastor" : "Department leader"}
      tab={tab}
      updated={updated}
    />
  );
}
