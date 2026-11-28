import { sql, type SQL, type SQLWrapper } from 'drizzle-orm';

/**
 * True when `memberId` currently belongs to an active department that the
 * user `leaderUserId` currently leads. This is the single definition of a
 * department leader's team, shared by messaging and birthdays.
 *
 * `today` is an ISO date (YYYY-MM-DD) that bounds both the leadership and the
 * membership assignment.
 */
export function ledByUserCondition(
  memberId: SQLWrapper,
  leaderUserId: SQLWrapper | string,
  churchId: string,
  today: string,
): SQL {
  return sql`exists (
    select 1 from department_members dm
    join departments d on d.id = dm.department_id
    join department_leaders dl on dl.department_id = d.id
    join member_profiles leader on leader.id = dl.member_id
    where dm.member_id = ${memberId}
      and d.church_id = ${churchId} and d.is_active = true
      and leader.user_id = ${leaderUserId}
      and dl.revoked_at is null and dl.starts_at <= ${today}
      and (dl.ends_at is null or dl.ends_at >= ${today})
      and dm.joined_at <= ${today}
      and (dm.left_at is null or dm.left_at > ${today})
  )`;
}
