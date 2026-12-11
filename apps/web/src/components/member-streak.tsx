type MemberStreakProps = {
  current: number;
  longest?: number;
  compact?: boolean;
};

export function MemberStreak({
  current,
  longest,
  compact = false,
}: MemberStreakProps) {
  if (current <= 0) return null;
  return (
    <span
      aria-label={`${current} event attendance streak${longest !== undefined ? `; longest streak ${longest}` : ""}`}
      className={`inline-flex items-center rounded-2xl border border-amber-200 bg-[#fffc00] font-semibold text-[#251900] shadow-sm shadow-[0_6px_18px_rgba(255,187,0,0.18)] ${compact ? "gap-1.5 px-2.5 py-1.5 text-xs" : "gap-2 px-3 py-2 text-sm"}`}
      title={longest !== undefined ? `Longest streak: ${longest}` : undefined}
    >
      <span aria-hidden="true" className="drop-shadow-sm">
        🔥
      </span>
      <span>{current}</span>
      <span className="font-semibold opacity-70">streak</span>
      {longest !== undefined && longest > current ? (
        <span className="ml-0.5 border-l border-black/15 pl-2 text-[10px] font-semibold opacity-60">
          best {longest}
        </span>
      ) : null}
    </span>
  );
}
