/**
 * The large round avatar that overlaps the profile banner. The thick border
 * matches the page background so it looks cut out of the banner.
 */
export function ProfileAvatarImage({
  name,
  photoUrl,
}: {
  name: string;
  photoUrl: string | null | undefined;
}) {
  const box =
    "profile-avatar-ring size-[84px] rounded-full border-4 border-white sm:size-[134px]";
  if (photoUrl)
    return (
      // eslint-disable-next-line @next/next/no-img-element -- uploaded member photos
      <img
        alt={`${name}'s profile photo`}
        className={`${box} bg-slate-100 object-cover`}
        src={photoUrl}
      />
    );
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
  return (
    <span
      aria-label={`${name}'s profile photo`}
      className={`${box} grid place-items-center bg-slate-900 text-2xl font-bold text-white sm:text-4xl`}
      role="img"
    >
      {initials || "?"}
    </span>
  );
}
