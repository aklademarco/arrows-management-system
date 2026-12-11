import { FiTrash2 } from "react-icons/fi";
import { AdminActionButton } from "@/components/admin-action-button";
import { deleteRegistration } from "./actions";

/**
 * Permanently deletes a pending registration. Collapsed by default and gated
 * by a required confirmation checkbox, so it works without client JavaScript
 * and can't be triggered by a single stray tap.
 */
export function DeleteRegistrationForm({
  userId,
  fullName,
  returnTo,
}: {
  userId: string;
  fullName: string;
  returnTo: string;
}) {
  return (
    <details className="group mt-4 rounded-lg border border-rose-200 bg-rose-50/40 text-sm">
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 px-3 font-semibold text-rose-700 marker:hidden">
        <FiTrash2 aria-hidden="true" />
        Delete registration
      </summary>
      <form action={deleteRegistration} className="grid gap-3 px-3 pb-3">
        <input name="userId" type="hidden" value={userId} />
        <input name="returnTo" type="hidden" value={returnTo} />
        <p className="text-slate-600">
          This permanently removes {fullName}&apos;s account and profile. Their
          email can be used to register again. This can&apos;t be undone.
        </p>
        <label className="inline-flex items-start gap-2 text-slate-700">
          <input
            className="mt-0.5 size-4 accent-rose-700"
            name="confirmDelete"
            required
            type="checkbox"
          />
          I understand this registration will be permanently deleted.
        </label>
        <AdminActionButton
          className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-rose-700 px-4 font-semibold text-white transition hover:bg-rose-800 sm:w-fit"
          pendingLabel="Deleting…"
          type="submit"
        >
          <FiTrash2 aria-hidden="true" />
          Delete permanently
        </AdminActionButton>
      </form>
    </details>
  );
}
