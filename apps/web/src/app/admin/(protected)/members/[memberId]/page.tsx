import Link from "next/link";
import { FiArrowLeft, FiMail, FiPhone } from "react-icons/fi";
import { AdminActionButton } from "@/components/admin-action-button";
import { AdminFeedback } from "@/components/admin-feedback";
import { reactivateUser, suspendUser } from "../../registrations/actions";
import { getAdminResource } from "../../registrations/admin-api";
import {
  addMemberToDepartment,
  adjustMemberPoints,
  archiveMember,
  endDepartmentMembership,
  setPrimaryDepartment,
  updateMember,
  updateMinistryRoles,
} from "../actions";

type MemberProfile = {
  id: string;
  userId: string;
  firstName: string;
  lastName: string;
  otherNames: string | null;
  email: string;
  phone: string | null;
  accountStatus: string;
  membershipStatus: string;
  emailVerifiedAt: string | null;
  createdAt: string;
  roles: string[];
  departmentMemberships: Array<{
    id: string;
    departmentId: string;
    departmentName: string;
    joinedAt: string;
    leftAt: string | null;
    isActive: boolean;
    isPrimary: boolean;
  }>;
};
type Department = { id: string; name: string; isActive: boolean };
type PointAdjustment = {
  id: string;
  points: number;
  reason: string;
  occurredAt: string;
  voidedAt: string | null;
};

export default async function MemberProfilePage({
  params,
  searchParams,
}: {
  params: Promise<{ memberId: string }>;
  searchParams: Promise<{ feedback?: string; message?: string }>;
}) {
  const [{ memberId }, feedback] = await Promise.all([params, searchParams]);
  const [member, departments, adjustments] = await Promise.all([
    getAdminResource<MemberProfile>(`/members/${memberId}`),
    getAdminResource<Department[]>("/departments"),
    getAdminResource<PointAdjustment[]>(
      `/leaderboards/members/${memberId}/adjustments`,
    ),
  ]);
  const name = [member.firstName, member.otherNames, member.lastName]
    .filter(Boolean)
    .join(" ");

  return (
    <main className="min-h-screen bg-[#e9edee] px-5 py-10 text-[#252b2d]">
      <div className="mx-auto max-w-4xl">
        <Link
          className="inline-flex items-center gap-2 font-semibold text-[#527193]"
          href="/admin/members"
        >
          <FiArrowLeft /> Back to members
        </Link>
        <header className="mt-6 rounded-[1.5rem] border border-[#dce3e4] bg-white/70 p-6 shadow-sm">
          <div className="flex flex-wrap justify-between gap-4">
            <div>
              <p className="text-sm font-semibold uppercase tracking-[0.16em] text-[#527193]">
                Member profile
              </p>
              <h1 className="mt-2 text-3xl font-bold">{name}</h1>
              <p className="mt-2 capitalize text-slate-600">
                {member.accountStatus.toLowerCase()} account ·{" "}
                {member.membershipStatus.toLowerCase()} membership
              </p>
            </div>
            <div className="space-y-2 text-sm">
              <p className="flex items-center gap-2">
                <FiMail /> {member.email}
              </p>
              <p className="flex items-center gap-2">
                <FiPhone /> {member.phone ?? "Not provided"}
              </p>
            </div>
          </div>
        </header>

        {(feedback.feedback === "success" || feedback.feedback === "error") &&
        feedback.message ? (
          <AdminFeedback kind={feedback.feedback} message={feedback.message} />
        ) : null}

        <section className="mt-6 rounded-[1.5rem] border border-violet-400/20 bg-white/70 p-6 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#527193]">
            Access control
          </p>
          <h2 className="mt-2 text-xl font-bold">Ministry access</h2>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            Assign the leadership workspace appropriate to this member. These
            changes take effect on their next sign-in.
          </p>
          <form action={updateMinistryRoles} className="mt-5 grid gap-3">
            <input name="memberId" type="hidden" value={member.id} />
            <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-[#dce3e4] bg-[#e9edee] p-4">
              <input
                className="mt-1 size-4 accent-violet-500"
                defaultChecked={member.roles.includes("PASTOR")}
                name="roles"
                type="checkbox"
                value="PASTOR"
              />
              <span>
                <span className="block font-semibold">Pastor</span>
                <span className="mt-1 block text-sm leading-5 text-slate-600">
                  Church-wide leadership workspace without personal attendance,
                  rankings, or streaks.
                </span>
              </span>
            </label>
            <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-[#dce3e4] bg-[#e9edee] p-4">
              <input
                className="mt-1 size-4 accent-violet-500"
                defaultChecked={member.roles.includes("DEPARTMENT_LEADER")}
                name="roles"
                type="checkbox"
                value="DEPARTMENT_LEADER"
              />
              <span>
                <span className="block font-semibold">Department leader</span>
                <span className="mt-1 block text-sm leading-5 text-slate-600">
                  Enables the leader workspace. Assign an active department
                  leadership term as well to grant team access.
                </span>
              </span>
            </label>
            <AdminActionButton
              className="mt-2 h-11 rounded-lg bg-[#242929] text-white px-5 font-semibold text-white hover:bg-[#242929] sm:ml-auto"
              pendingLabel="Updating access…"
              type="submit"
            >
              Save ministry access
            </AdminActionButton>
          </form>
        </section>

        <section className="mt-6 rounded-[1.5rem] border border-[#dce3e4] bg-white/70 p-6 shadow-sm">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-xl font-bold">Leaderboard points</h2>
              <p className="mt-1 text-sm text-slate-600">
                Award or deduct secondary points without changing attendance
                scores.
              </p>
            </div>
            <span className="text-xs font-semibold text-slate-500">
              Audited ledger
            </span>
          </div>
          <form
            action={adjustMemberPoints}
            className="mt-5 grid gap-3 md:grid-cols-[10rem_1fr_auto]"
          >
            <input name="memberId" type="hidden" value={member.id} />
            <label className="grid gap-1.5 text-xs font-semibold text-slate-600">
              Points
              <input
                className="h-11 rounded-lg border border-[#d4dcdd] bg-[#e9edee] px-3 text-[#252b2d]"
                max={1000}
                min={-1000}
                name="points"
                placeholder="e.g. 10 or -5"
                required
                type="number"
              />
            </label>
            <label className="grid gap-1.5 text-xs font-semibold text-slate-600">
              Reason
              <input
                className="h-11 rounded-lg border border-[#d4dcdd] bg-[#e9edee] px-3 text-[#252b2d]"
                maxLength={180}
                minLength={3}
                name="reason"
                placeholder="Why are the points changing?"
                required
              />
            </label>
            <AdminActionButton
              className="mt-auto h-11 rounded-lg bg-[#242929] text-white px-5 font-semibold text-white hover:bg-[#242929]"
              pendingLabel="Recording…"
            >
              Record adjustment
            </AdminActionButton>
          </form>
          {adjustments.length > 0 ? (
            <div className="mt-5 divide-y divide-[#e1e7e8] border-t border-[#e1e7e8]">
              {adjustments.map((entry) => (
                <div
                  className="flex items-start justify-between gap-4 py-3"
                  key={entry.id}
                >
                  <div>
                    <p className="text-sm font-semibold text-slate-800">
                      {entry.reason}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      {new Intl.DateTimeFormat("en-GH", {
                        dateStyle: "medium",
                        timeStyle: "short",
                        timeZone: "Africa/Accra",
                      }).format(new Date(entry.occurredAt))}
                    </p>
                  </div>
                  <span
                    className={
                      entry.points > 0
                        ? "rounded-md bg-emerald-50 px-2 py-1 text-sm font-semibold text-emerald-700"
                        : "rounded-md bg-rose-50 px-2 py-1 text-sm font-semibold text-rose-700"
                    }
                  >
                    {entry.points > 0 ? "+" : ""}
                    {entry.points} pts
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="mt-5 border-t border-[#e1e7e8] pt-4 text-sm text-slate-500">
              No manual point adjustments yet.
            </p>
          )}
        </section>

        <section className="mt-6 rounded-[1.5rem] border border-[#dce3e4] bg-white/70 p-6 shadow-sm">
          <h2 className="text-xl font-bold">Department history</h2>
          {member.departmentMemberships.length === 0 ? (
            <p className="mt-4 text-slate-600">No department assignments.</p>
          ) : (
            <div className="mt-4 grid gap-3">
              {member.departmentMemberships.map((membership) => (
                <div
                  className="flex flex-wrap justify-between gap-3 rounded-xl border border-[#dce3e4] p-4"
                  key={membership.id}
                >
                  <div>
                    <p className="font-semibold">
                      <Link
                        className="text-[#527193] hover:underline"
                        href={`/admin/members?departmentId=${membership.departmentId}`}
                      >
                        {membership.departmentName}
                      </Link>
                      {membership.isPrimary ? " · Primary" : ""}
                    </p>
                    <p className="mt-1 text-sm text-slate-600">
                      Joined {membership.joinedAt}
                      {membership.leftAt ? ` · Left ${membership.leftAt}` : ""}
                    </p>
                  </div>
                  <span className="text-sm font-semibold">
                    {membership.isActive ? "Active" : "Historical"}
                  </span>
                  {membership.isActive ? (
                    <details className="w-full border-t border-[#e1e7e8] pt-3">
                      <summary className="cursor-pointer text-sm font-semibold text-red-700">
                        End membership
                      </summary>
                      <form
                        action={endDepartmentMembership}
                        className="mt-3 grid gap-3 md:grid-cols-2"
                      >
                        <input
                          name="memberId"
                          type="hidden"
                          value={member.id}
                        />
                        <input
                          name="departmentId"
                          type="hidden"
                          value={membership.departmentId}
                        />
                        <input
                          name="membershipId"
                          type="hidden"
                          value={membership.id}
                        />
                        <input
                          className="h-10 rounded-lg border border-[#d4dcdd] px-3"
                          name="leftAt"
                          type="date"
                        />
                        <input
                          className="h-10 rounded-lg border border-[#d4dcdd] px-3"
                          minLength={3}
                          name="reason"
                          placeholder="Reason"
                          required
                        />
                        {membership.isPrimary ? (
                          <select
                            className="h-10 rounded-lg border border-[#d4dcdd] bg-white/70 px-3"
                            name="replacementPrimaryMembershipId"
                          >
                            <option value="">No replacement primary</option>
                            {member.departmentMemberships
                              .filter(
                                (candidate) =>
                                  candidate.isActive &&
                                  candidate.id !== membership.id,
                              )
                              .map((candidate) => (
                                <option key={candidate.id} value={candidate.id}>
                                  {candidate.departmentName}
                                </option>
                              ))}
                          </select>
                        ) : null}
                        <AdminActionButton
                          className="h-10 rounded-lg bg-red-700 px-4 font-semibold text-white"
                          pendingLabel="Ending…"
                        >
                          End membership
                        </AdminActionButton>
                      </form>
                    </details>
                  ) : null}
                </div>
              ))}
            </div>
          )}
        </section>

        {member.departmentMemberships.some(
          (membership) => membership.isActive,
        ) ? (
          <section className="mt-6 rounded-[1.5rem] border border-[#dce3e4] bg-white/70 p-6 shadow-sm">
            <h2 className="text-xl font-bold">Primary department</h2>
            <form
              action={setPrimaryDepartment}
              className="mt-4 grid gap-3 md:grid-cols-2"
            >
              <input name="memberId" type="hidden" value={member.id} />
              <select
                className="h-11 rounded-lg border border-[#d4dcdd] bg-white/70 px-3"
                defaultValue={
                  member.departmentMemberships.find(
                    (membership) => membership.isActive && membership.isPrimary,
                  )?.id ?? ""
                }
                name="departmentMembershipId"
              >
                <option value="">No primary department</option>
                {member.departmentMemberships
                  .filter((membership) => membership.isActive)
                  .map((membership) => (
                    <option key={membership.id} value={membership.id}>
                      {membership.departmentName}
                    </option>
                  ))}
              </select>
              <input
                className="h-11 rounded-lg border border-[#d4dcdd] px-3"
                name="effectiveOn"
                type="date"
              />
              <input
                className="h-11 rounded-lg border border-[#d4dcdd] px-3"
                minLength={3}
                name="reason"
                placeholder="Reason for change"
                required
              />
              <AdminActionButton
                className="h-11 rounded-lg bg-[#242929] text-white px-5 font-semibold text-white"
                pendingLabel="Updating…"
              >
                Update primary department
              </AdminActionButton>
            </form>
          </section>
        ) : null}

        {member.accountStatus !== "ARCHIVED" ? (
          <section className="mt-6 rounded-[1.5rem] border border-[#dce3e4] bg-white/70 p-6 shadow-sm">
            <h2 className="text-xl font-bold">Add department membership</h2>
            <form
              action={addMemberToDepartment}
              className="mt-4 grid gap-3 md:grid-cols-[1fr_12rem_auto_auto]"
            >
              <input name="memberId" type="hidden" value={member.id} />
              <select
                className="h-11 rounded-lg border border-[#d4dcdd] bg-white/70 px-3"
                name="departmentId"
                required
              >
                <option value="">Select department</option>
                {departments
                  .filter((department) => department.isActive)
                  .map((department) => (
                    <option key={department.id} value={department.id}>
                      {department.name}
                    </option>
                  ))}
              </select>
              <input
                className="h-11 rounded-lg border border-[#d4dcdd] px-3"
                name="joinedAt"
                type="date"
              />
              <label className="flex items-center gap-2 text-sm font-semibold">
                <input name="makePrimary" type="checkbox" />
                Make primary
              </label>
              <AdminActionButton
                className="h-11 rounded-lg bg-[#242929] text-white px-5 font-semibold text-white md:col-start-4"
                pendingLabel="Adding…"
              >
                Add membership
              </AdminActionButton>
            </form>
          </section>
        ) : null}

        <section
          className="mt-6 scroll-mt-6 rounded-[1.5rem] border border-[#dce3e4] bg-white/70 p-6 shadow-sm"
          id="edit-member"
        >
          <h2 className="text-xl font-bold">Edit member</h2>
          <form
            action={updateMember}
            className="mt-5 grid gap-4 sm:grid-cols-2"
          >
            <input name="memberId" type="hidden" value={member.id} />
            <label className="grid gap-2 text-sm font-semibold">
              First name
              <input
                className="h-11 rounded-lg border border-[#d4dcdd] px-3 font-normal"
                defaultValue={member.firstName}
                name="firstName"
                required
              />
            </label>
            <label className="grid gap-2 text-sm font-semibold">
              Last name
              <input
                className="h-11 rounded-lg border border-[#d4dcdd] px-3 font-normal"
                defaultValue={member.lastName}
                name="lastName"
                required
              />
            </label>
            <label className="grid gap-2 text-sm font-semibold">
              Other names
              <input
                className="h-11 rounded-lg border border-[#d4dcdd] px-3 font-normal"
                defaultValue={member.otherNames ?? ""}
                name="otherNames"
              />
            </label>
            <label className="grid gap-2 text-sm font-semibold">
              Phone
              <input
                className="h-11 rounded-lg border border-[#d4dcdd] px-3 font-normal"
                defaultValue={member.phone ?? ""}
                name="phone"
                placeholder="+233240000000"
              />
            </label>
            <label className="grid gap-2 text-sm font-semibold">
              Membership status
              <select
                className="h-11 rounded-lg border border-[#d4dcdd] bg-white/70 px-3 font-normal"
                defaultValue={member.membershipStatus}
                name="membershipStatus"
              >
                <option value="ACTIVE">Active</option>
                <option value="INACTIVE">Inactive</option>
                <option value="ON_LEAVE">On leave</option>
                <option value="ARCHIVED">Archived</option>
              </select>
            </label>
            <div className="flex items-end">
              <AdminActionButton
                className="h-11 rounded-lg bg-[#242929] text-white px-5 font-semibold text-white"
                pendingLabel="Saving…"
              >
                Save changes
              </AdminActionButton>
            </div>
          </form>
        </section>

        {member.accountStatus === "ACTIVE" ? (
          <form
            action={suspendUser}
            className="mt-6 flex gap-3 rounded-[1.5rem] border border-red-200 bg-white/70 p-6"
          >
            <input name="userId" type="hidden" value={member.userId} />
            <input name="memberId" type="hidden" value={member.id} />
            <input
              className="h-11 min-w-0 flex-1 rounded-lg border px-3"
              minLength={3}
              name="reason"
              placeholder="Suspension reason"
              required
            />
            <AdminActionButton
              className="rounded-lg bg-red-700 px-5 font-semibold text-white"
              pendingLabel="Suspending…"
            >
              Suspend
            </AdminActionButton>
          </form>
        ) : null}
        {member.accountStatus === "SUSPENDED" ? (
          <form
            action={reactivateUser}
            className="mt-6 rounded-[1.5rem] border border-green-200 bg-white/70 p-6"
          >
            <input name="userId" type="hidden" value={member.userId} />
            <input name="memberId" type="hidden" value={member.id} />
            <AdminActionButton
              className="rounded-lg bg-green-700 px-5 py-3 font-semibold text-white"
              pendingLabel="Reactivating…"
            >
              Reactivate account
            </AdminActionButton>
          </form>
        ) : null}

        {member.accountStatus !== "ARCHIVED" ? (
          <section className="mt-6 rounded-2xl border border-red-300 bg-red-50 p-6">
            <h2 className="text-xl font-bold text-red-900">Archive member</h2>
            <p className="mt-2 text-sm leading-6 text-red-800">
              Archiving removes account access and closes current department
              assignments. Historical records are preserved.
            </p>
            <form action={archiveMember} className="mt-4">
              <input name="memberId" type="hidden" value={member.id} />
              <AdminActionButton
                className="rounded-lg bg-red-800 px-5 py-3 font-semibold text-white hover:bg-red-900"
                pendingLabel="Archiving…"
              >
                Archive member
              </AdminActionButton>
            </form>
          </section>
        ) : null}
      </div>
    </main>
  );
}
