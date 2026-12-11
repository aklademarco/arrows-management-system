import Link from "next/link";
import {
  FiCheck,
  FiClock,
  FiMail,
  FiSearch,
  FiUserCheck,
  FiX,
} from "react-icons/fi";
import { AdminActionButton } from "@/components/admin-action-button";
import { AdminFeedback } from "@/components/admin-feedback";
import {
  approveRegistration,
  rejectRegistration,
  sendVerificationReminder,
} from "./actions";
import { getAdminResource } from "./admin-api";
import { DeleteRegistrationForm } from "./delete-registration-form";

type Registration = {
  id: string;
  email: string;
  phone: string | null;
  firstName: string;
  lastName: string;
  otherNames: string | null;
  requestedDepartmentId: string | null;
  requestedDepartmentName: string | null;
  emailVerifiedAt: string | null;
  createdAt: string;
};

type DepartmentOption = {
  id: string;
  name: string;
};

type RegistrationsPageData = {
  items: Registration[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
};

export default async function RegistrationsPage({
  searchParams,
}: {
  searchParams: Promise<{
    search?: string;
    requestedDepartmentId?: string;
    page?: string;
    feedback?: string;
    message?: string;
  }>;
}) {
  const parameters = await searchParams;
  const query = new URLSearchParams();
  if (parameters.search) {
    query.set("search", parameters.search);
  }
  if (parameters.requestedDepartmentId) {
    query.set("requestedDepartmentId", parameters.requestedDepartmentId);
  }
  query.set("page", parameters.page ?? "1");

  const [registrationPage, departmentOptions] = await Promise.all([
    getAdminResource<RegistrationsPageData>(
      `/admin/registrations?${query.toString()}`,
    ),
    getAdminResource<DepartmentOption[]>(
      "/admin/registrations/department-options",
    ),
  ]);
  const registrations = registrationPage.items;
  const currentReturnTo = `/admin/registrations?${query.toString()}`;
  const pageHref = (page: number) => {
    const nextQuery = new URLSearchParams(query);
    nextQuery.set("page", String(page));
    return `/admin/registrations?${nextQuery.toString()}`;
  };

  return (
    <main className="min-h-screen bg-[#e9edee] px-5 py-10 text-[#252b2d]">
      <div className="mx-auto max-w-7xl">
        <div className="flex flex-wrap items-end justify-between gap-5 border-b border-[#dce3e4] pb-7">
          <div>
            <p className="text-sm font-semibold uppercase tracking-[0.16em] text-[#527193]">
              People
            </p>
            <h1 className="mt-2 text-3xl font-bold tracking-tight">
              Registration approvals
            </h1>
            <p className="mt-2 text-slate-600">
              Review registrations before granting member access. You can
              approve people you know without waiting for email verification.
            </p>
          </div>
          <div className="ml-auto inline-flex items-center gap-3 rounded-lg border border-amber-400/20 bg-amber-50 px-4 py-2.5 text-amber-800">
            <FiClock className="text-amber-800" aria-hidden="true" />
            <span className="text-sm font-semibold">
              {registrationPage.total} pending
            </span>
          </div>
          <Link
            className="font-semibold text-[#527193] hover:text-[#426b9f]"
            href="/admin/members"
          >
            Member directory
          </Link>
        </div>

        {(parameters.feedback === "success" ||
          parameters.feedback === "error") &&
        parameters.message ? (
          <AdminFeedback
            kind={parameters.feedback}
            message={parameters.message}
          />
        ) : null}

        <form
          className="mt-8 grid gap-3 rounded-[1.5rem] border border-[#dce3e4] bg-white/70 p-4 shadow-sm md:grid-cols-[1fr_18rem_auto]"
          method="get"
        >
          <label className="relative">
            <span className="sr-only">Search registrations</span>
            <FiSearch
              aria-hidden="true"
              className="absolute left-3 top-3.5 text-slate-600"
            />
            <input
              className="h-11 w-full rounded-lg border border-[#d4dcdd] pl-10 pr-3 outline-none focus:border-violet-400"
              defaultValue={parameters.search}
              name="search"
              placeholder="Search name, email, or phone"
            />
          </label>
          <label>
            <span className="sr-only">Filter by requested department</span>
            <select
              className="h-11 w-full rounded-lg border border-[#d4dcdd] bg-white/70 px-3 outline-none focus:border-violet-400"
              defaultValue={parameters.requestedDepartmentId ?? ""}
              name="requestedDepartmentId"
            >
              <option value="">All requested departments</option>
              {departmentOptions.map((department) => (
                <option key={department.id} value={department.id}>
                  {department.name}
                </option>
              ))}
            </select>
          </label>
          <button
            className="h-11 rounded-lg bg-slate-100 px-5 font-semibold text-slate-950 transition hover:bg-white"
            type="submit"
          >
            Apply filters
          </button>
        </form>

        {registrations.length === 0 ? (
          <section className="mt-8 grid min-h-80 place-items-center rounded-2xl border border-dashed border-[#d4dcdd] bg-white/70 p-8 text-center">
            <div>
              <FiUserCheck
                className="mx-auto text-5xl text-[#527193]"
                aria-hidden="true"
              />
              <h2 className="mt-4 text-xl font-bold">All caught up</h2>
              <p className="mt-2 text-slate-600">
                There are no registrations awaiting review.
              </p>
            </div>
          </section>
        ) : (
          <div className="mt-8 grid gap-5">
            {registrations.map((registration) => (
              <article
                className="rounded-[1.5rem] border border-[#dce3e4] bg-white/70 p-5 shadow-[0_12px_35px_rgba(0,0,0,0.16)] transition hover:border-[#d4dcdd]"
                key={registration.id}
              >
                <div className="flex flex-wrap justify-between gap-5">
                  <div className="flex gap-4">
                    <span className="grid size-12 shrink-0 place-items-center rounded-full bg-violet-500/15 font-semibold text-[#426b9f]">
                      {registration.firstName[0]}
                      {registration.lastName[0]}
                    </span>
                    <div>
                      <h2 className="text-lg font-semibold">
                        {registration.firstName} {registration.otherNames}{" "}
                        {registration.lastName}
                      </h2>
                      <p className="mt-1 flex items-center gap-2 text-sm text-slate-600">
                        <FiMail aria-hidden="true" />
                        {registration.email}
                      </p>
                      <p className="mt-1 text-sm text-slate-600">
                        Registered{" "}
                        {new Intl.DateTimeFormat("en-GH", {
                          dateStyle: "medium",
                        }).format(new Date(registration.createdAt))}
                      </p>
                      <p className="mt-1 text-sm text-slate-600">
                        Requested department:{" "}
                        {registration.requestedDepartmentName ??
                          "None selected"}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`h-fit rounded-full border px-3 py-1 text-xs font-semibold ${registration.emailVerifiedAt ? "border-emerald-400/20 bg-emerald-50 text-emerald-700" : "border-amber-400/20 bg-amber-50 text-amber-800"}`}
                  >
                    {registration.emailVerifiedAt
                      ? "Email verified"
                      : "Awaiting email verification"}
                  </span>
                </div>
                <Link
                  className="mt-4 inline-flex text-sm font-semibold text-[#527193] hover:text-[#426b9f]"
                  href={`/admin/registrations/${registration.id}`}
                >
                  View registration details
                </Link>

                {!registration.emailVerifiedAt ? (
                  <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-400/15 bg-amber-400/8 p-3 text-sm text-amber-800">
                    <p>
                      This email isn&apos;t verified yet. If you know this
                      person, you can still approve them below.
                    </p>
                    <form action={sendVerificationReminder}>
                      <input
                        name="userId"
                        type="hidden"
                        value={registration.id}
                      />
                      <input
                        name="returnTo"
                        type="hidden"
                        value={currentReturnTo}
                      />
                      <AdminActionButton
                        className="inline-flex h-9 items-center gap-2 rounded-lg border border-amber-300/25 bg-amber-300/10 px-3 font-semibold text-amber-900 transition hover:bg-amber-300/15"
                        pendingLabel="Sending reminder…"
                        type="submit"
                      >
                        <FiMail aria-hidden="true" />
                        Send verification reminder
                      </AdminActionButton>
                    </form>
                  </div>
                ) : null}
                <div className="mt-5 grid gap-4 border-t border-[#e1e7e8] pt-5 lg:grid-cols-2">
                  <form action={approveRegistration} className="grid gap-3">
                    <input
                      name="userId"
                      type="hidden"
                      value={registration.id}
                    />
                    <label className="grid gap-2 text-sm font-semibold text-slate-700">
                      Primary department
                      <select
                        className="h-11 rounded-lg border border-[#d4dcdd] bg-white/70 px-3 font-normal outline-none focus:border-violet-400"
                        defaultValue={registration.requestedDepartmentId ?? ""}
                        name="primaryDepartmentId"
                        required
                      >
                        <option disabled value="">
                          Select a department
                        </option>
                        {departmentOptions.map((department) => (
                          <option key={department.id} value={department.id}>
                            {department.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    {departmentOptions.length > 1 ? (
                      <fieldset>
                        <legend className="text-sm font-semibold text-slate-700">
                          Additional departments
                        </legend>
                        <div className="mt-2 flex flex-wrap gap-3">
                          {departmentOptions.map((department) => (
                            <label
                              className="inline-flex items-center gap-2 text-sm text-slate-600"
                              key={department.id}
                            >
                              <input
                                className="size-4 accent-violet-500"
                                name="additionalDepartmentIds"
                                type="checkbox"
                                value={department.id}
                              />
                              {department.name}
                            </label>
                          ))}
                        </div>
                      </fieldset>
                    ) : null}
                    {!registration.emailVerifiedAt ? (
                      <label className="inline-flex items-start gap-2 text-sm text-slate-700">
                        <input
                          className="mt-0.5 size-4 accent-emerald-600"
                          name="skipEmailVerification"
                          required
                          type="checkbox"
                        />
                        I know this person. Approve without email
                        verification.
                      </label>
                    ) : null}
                    <div className="flex gap-2">
                      <input
                        className="min-w-0 flex-1 rounded-lg border border-[#d4dcdd] px-3 text-sm outline-none focus:border-violet-400"
                        name="note"
                        placeholder="Approval note (optional)"
                      />
                      <button
                        className="inline-flex h-11 items-center gap-2 rounded-lg bg-emerald-500 px-4 font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:bg-slate-700 disabled:text-slate-600"
                        type="submit"
                        disabled={departmentOptions.length === 0}
                      >
                        <FiCheck aria-hidden="true" />
                        Approve
                      </button>
                    </div>
                  </form>
                  <form action={rejectRegistration} className="flex gap-2">
                    <input
                      name="userId"
                      type="hidden"
                      value={registration.id}
                    />
                    <input
                      className="min-w-0 flex-1 rounded-lg border border-[#d4dcdd] px-3 text-sm outline-none focus:border-red-700"
                      name="reason"
                      placeholder="Reason for rejection"
                      required
                      minLength={3}
                    />
                    <button
                      className="inline-flex h-11 items-center gap-2 rounded-lg border border-rose-400/25 bg-rose-50 px-4 font-semibold text-rose-700 transition hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-50"
                      type="submit"
                      disabled={!registration.emailVerifiedAt}
                      title={
                        registration.emailVerifiedAt
                          ? undefined
                          : "Unverified registrations can be approved or deleted."
                      }
                    >
                      <FiX aria-hidden="true" />
                      Reject
                    </button>
                  </form>
                </div>
                <DeleteRegistrationForm
                  fullName={`${registration.firstName} ${registration.lastName}`}
                  returnTo={currentReturnTo}
                  userId={registration.id}
                />
              </article>
            ))}
          </div>
        )}

        {registrationPage.totalPages > 1 ? (
          <nav
            aria-label="Registration pages"
            className="mt-8 flex flex-wrap items-center justify-between"
          >
            {registrationPage.page > 1 ? (
              <Link
                className="rounded-lg border border-[#d4dcdd] bg-white/70 px-4 py-2 text-sm font-semibold hover:bg-[#e9edee]"
                href={pageHref(registrationPage.page - 1)}
              >
                Previous
              </Link>
            ) : (
              <span />
            )}
            <span className="text-sm text-slate-600">
              Page {registrationPage.page} of {registrationPage.totalPages}
            </span>
            {registrationPage.page < registrationPage.totalPages ? (
              <Link
                className="rounded-lg border border-[#d4dcdd] bg-white/70 px-4 py-2 text-sm font-semibold hover:bg-[#e9edee]"
                href={pageHref(registrationPage.page + 1)}
              >
                Next
              </Link>
            ) : (
              <span />
            )}
          </nav>
        ) : null}
      </div>
    </main>
  );
}
