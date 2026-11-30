/** The signed-in person's own profile, as returned by GET /members/me. */
export type OwnProfile = {
  firstName: string;
  lastName: string;
  otherNames?: string | null;
  dateOfBirth?: string | null;
  homeAddress?: string | null;
  closestLandmark?: string | null;
  occupation?: string | null;
  email: string;
  phone?: string | null;
  membershipStatus: string;
  profilePhotoUrl?: string | null;
  directoryBio?: string | null;
  directoryVisible: boolean;
  directoryPhoneVisible: boolean;
  skills: string[];
  /** When the profile was created; absent from older API versions. */
  joinedAt?: string;
  /** Names of the departments the person currently serves in. */
  departments?: string[];
};

/** One row of GET /attendance/me, as the profile shows it. */
export type ProfileAttendance = {
  id: string;
  eventName: string;
  eventStartsAt: string;
  status: string;
  pointsAwarded: number;
};

const ATTENDED = new Set(["EARLY", "ON_TIME", "LATE"]);

export function profileStats(attendance: ProfileAttendance[]) {
  return {
    attended: attendance.filter((row) => ATTENDED.has(row.status)).length,
    points: attendance.reduce((sum, row) => sum + row.pointsAwarded, 0),
  };
}

const CHURCH_TIME_ZONE = "Africa/Accra";

/** "12 March": birthdays are shown without the year, as elsewhere in ACMS. */
export function formatBirthday(dateOfBirth: string) {
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  }).format(new Date(`${dateOfBirth.slice(0, 10)}T00:00:00Z`));
}

/** "Joined November 2026". */
export function formatJoined(joinedAt: string) {
  return `Joined ${new Intl.DateTimeFormat("en-GB", {
    month: "long",
    year: "numeric",
    timeZone: CHURCH_TIME_ZONE,
  }).format(new Date(joinedAt))}`;
}

/** "Sun, 29 Nov 2026". */
export function formatServiceDate(startsAt: string) {
  return new Intl.DateTimeFormat("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: CHURCH_TIME_ZONE,
  }).format(new Date(startsAt));
}
