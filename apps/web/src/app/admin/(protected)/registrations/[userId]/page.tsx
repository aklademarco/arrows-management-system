import Link from "next/link";
import { FiArrowLeft, FiCheckCircle, FiMail, FiPhone } from "react-icons/fi";
import { AdminActionButton } from "@/components/admin-action-button";
import { AdminFeedback } from "@/components/admin-feedback";
import {
  reactivateUser,
  sendVerificationReminder,
  suspendUser,
} from "../actions";
import { getAdminResource } from "../admin-api";
import { DeleteRegistrationForm } from "../delete-registration-form";

type RegistrationDetail = {
  id: string;
  email: string;
  phone: string | null;
  accountStatus: string;
  emailVerifiedAt: string | null;
  createdAt: string;
  updatedAt: string;
  firstName: string;
  lastName: string;
  otherNames: string | null;
  membershipStatus: string;
  requestedDepartmentId: string | null;
  requestedDepartmentName: string | null;
};

function formatStatus(status: string) {
  return status.toLowerCase().replaceAll("_", " ");
}

export default async function RegistrationDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ userId: string }>;
  searchParams: Promise<{ feedback?: string; message?: string }>;
}) {
  const [{ userId }, feedback] = await Promise.all([params, searchParams]);
  const registration = await getAdminResource<RegistrationDetail>(
    `/admin/registrations/${userId}`,
    { notFoundOn404: true },
  );
  const fullName = [
    registration.firstName,
    registration.otherNames,
    registration.lastName,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <main className="min-h-screen bg-[#e9edee] px-5 py-10 text-[#252b2d]">
      <div className="mx-auto max-w-4xl">
        <Link
          className="inline-flex items-center gap-2 text-sm font-semibold text-[#527193] hover:text-[#426b9f]"
          href="/admin/registrations"
        >
          <FiArrowLeft aria-hidden="true" />
          Back to registrations
        </Link>

        <header className="mt-6 rounded-[1.5rem] border border-[#dce3e4] bg-white/70 p-6 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-sm font-semibold uppercase tracking-[0.16em] text-[#527193]">
                Registration details
              </p>
              <h1 className="mt-2 text-3xl font-bold tracking-tight">
                {fullName}
              </h1>
              <p className="mt-2 capitalize text-slate-600">
                {formatStatus(registration.accountStatus)}
              </p>
            </div>
            {registration.emailVerifiedAt ? (
              <span className="inline-flex items-center gap-2 rounded-full border border-emerald-400/20 bg-emerald-50 px-3 py-1 text-sm font-semibold text-emerald-700">
                <FiCheckCircle aria-hidden="true" />
                Email verified
              </span>
            ) : (
              <span className="rounded-full border border-amber-400/20 bg-amber-50 px-3 py-1 text-sm font-semibold text-amber-800">
                Email not verified
              </span>
            )}
          </div>
        </header>

        {(feedback.feedback === "success" || feedback.feedback === "error") &&
        feedback.message ? (
          <AdminFeedback kind={feedback.feedback} message={feedback.message} />
        ) : null}

        {!registration.emailVerifiedAt &&
        registration.accountStatus === "PENDING_APPROVAL" ? (
          <section className="mt-6 rounded-2xl border border-amber-400/20 bg-amber-400/4 p-6 shadow-sm">
            <h2 className="text-xl font-bold text-amber-800">
              Email not verified
            </h2>
            <p className="mt-2 text-sm leading-6 text-slate-600">
              Send a new verification link to {registration.email}. The link
              expires after 24 hours and the account is protected by a resend
              limit. If you know this person, you can approve them from the
              registrations list without waiting.
            </p>
            <form action={sendVerificationReminder} className="mt-4">
              <input name="userId" type="hidden" value={registration.id} />
              <input
                name="returnTo"
                type="hidden"
                value={`/admin/registrations/${registration.id}`}
              />
              <AdminActionButton
                className="inline-flex h-11 items-center gap-2 rounded-lg bg-[#242929] text-white px-5 font-semibold text-white transition hover:bg-[#242929]"
                pendingLabel="Sending reminder…"
                type="submit"
              >
                <FiMail aria-hidden="true" />
                Send verification reminder
              </AdminActionButton>
            </form>
          </section>
        ) : null}

        <section className="mt-6 rounded-[1.5rem] border border-[#dce3e4] bg-white/70 p-6 shadow-sm">
          <h2 className="text-xl font-bold">Member information</h2>
          <dl className="mt-5 grid gap-5 sm:grid-cols-2">
            <div>
              <dt className="text-sm font-semibold text-slate-600">Email</dt>
              <dd className="mt-1 flex items-center gap-2">
                <FiMail aria-hidden="true" className="text-slate-600" />
                {registration.email}
              </dd>
            </div>
            <div>
              <dt className="text-sm font-semibold text-slate-600">Phone</dt>
              <dd className="mt-1 flex items-center gap-2">
                <FiPhone aria-hidden="true" className="text-slate-600" />
                {registration.phone ?? "Not provided"}
              </dd>
            </div>
            <div>
              <dt className="text-sm font-semibold text-slate-600">
                Requested department
              </dt>
              <dd className="mt-1">
                {registration.requestedDepartmentName ?? "Not selected"}
              </dd>
            </div>
            <div>
              <dt className="text-sm font-semibold text-slate-600">
                Membership status
              </dt>
              <dd className="mt-1 capitalize">
                {formatStatus(registration.membershipStatus)}
              </dd>
            </div>
            <div>
              <dt className="text-sm font-semibold text-slate-600">
                Registered
              </dt>
              <dd className="mt-1">
                {new Intl.DateTimeFormat("en-GH", {
                  dateStyle: "long",
                  timeStyle: "short",
                }).format(new Date(registration.createdAt))}
              </dd>
            </div>
            <div>
              <dt className="text-sm font-semibold text-slate-600">
                Email verified
              </dt>
              <dd className="mt-1">
                {registration.emailVerifiedAt
                  ? new Intl.DateTimeFormat("en-GH", {
                      dateStyle: "long",
                      timeStyle: "short",
                    }).format(new Date(registration.emailVerifiedAt))
                  : "Not yet verified"}
              </dd>
            </div>
          </dl>
        </section>

        {registration.accountStatus === "PENDING_APPROVAL" ? (
          <DeleteRegistrationForm
            fullName={fullName}
            returnTo={`/admin/registrations/${registration.id}`}
            userId={registration.id}
          />
        ) : null}

        {registration.accountStatus === "ACTIVE" ? (
          <section className="mt-6 rounded-2xl border border-rose-400/20 bg-rose-400/4 p-6 shadow-sm">
            <h2 className="text-xl font-bold text-rose-700">Suspend account</h2>
            <p className="mt-2 text-sm text-slate-600">
              Suspension immediately blocks protected access while preserving
              the member&apos;s history.
            </p>
            <form action={suspendUser} className="mt-4 flex gap-3">
              <input name="userId" type="hidden" value={registration.id} />
              <input
                className="h-11 min-w-0 flex-1 rounded-lg border border-[#d4dcdd] px-3 outline-none focus:border-red-700"
                minLength={3}
                name="reason"
                placeholder="Reason for suspension"
                required
              />
              <button
                className="rounded-lg bg-red-700 px-5 font-semibold text-white hover:bg-red-800"
                type="submit"
              >
                Suspend
              </button>
            </form>
          </section>
        ) : null}

        {registration.accountStatus === "SUSPENDED" ? (
          <section className="mt-6 rounded-2xl border border-emerald-400/20 bg-emerald-400/4 p-6 shadow-sm">
            <h2 className="text-xl font-bold text-emerald-700">
              Reactivate account
            </h2>
            <p className="mt-2 text-sm text-slate-600">
              Reactivation restores access using the member&apos;s existing
              roles and assignments.
            </p>
            <form action={reactivateUser} className="mt-4">
              <input name="userId" type="hidden" value={registration.id} />
              <button
                className="rounded-lg bg-green-700 px-5 py-3 font-semibold text-white hover:bg-green-800"
                type="submit"
              >
                Reactivate
              </button>
            </form>
          </section>
        ) : null}
      </div>
    </main>
  );
}
