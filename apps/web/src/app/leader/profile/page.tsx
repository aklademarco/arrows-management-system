import {
  LeadershipProfilePage,
  type LeadershipProfile,
} from "@/components/leadership-profile-page";
import { profileTab } from "@/components/profile/profile-view";
import type { ProfileAttendance } from "@/lib/own-profile";

import { getLeaderResource } from "../leader-api";

export default async function LeaderProfile({
  searchParams,
}: {
  searchParams: Promise<{ edit?: string; updated?: string; tab?: string }>;
}) {
  const [profile, attendance, parameters] = await Promise.all([
    getLeaderResource<LeadershipProfile>("/members/me"),
    getLeaderResource<ProfileAttendance[]>("/attendance/me"),
    searchParams,
  ]);

  return (
    <LeadershipProfilePage
      attendance={attendance}
      edit={parameters.edit === "1"}
      profile={profile}
      tab={profileTab(parameters.tab)}
      updated={parameters.updated === "1"}
      workspace="leader"
    />
  );
}
