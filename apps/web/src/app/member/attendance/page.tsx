import { FiCalendar, FiMapPin } from "react-icons/fi";
import { getMemberResource } from "../member-api";
import type { Attendance } from "../member-types";
import {
  AttendanceStatusBadge,
  attendanceStatusTone,
} from "@/components/attendance-status";

const dateFormatter = new Intl.DateTimeFormat("en-GH", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Africa/Accra",
});

export default async function AttendanceHistoryPage() {
  const attendanceHistory =
    await getMemberResource<Attendance[]>("/attendance/me");

  return (
    <main className="attendance-history min-h-screen bg-slate-50 px-5 py-8 text-slate-950">
      <div className="mx-auto max-w-5xl">
        <header>
          <p className="text-sm font-semibold uppercase tracking-[0.16em] text-[#6b21a8]">
            Your records
          </p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight">
            Attendance history
          </h1>
          <p className="mt-2 max-w-2xl text-slate-600">
            Review your recorded attendance, check-in method, and points for
            recent church events.
          </p>
        </header>

        {attendanceHistory.length === 0 ? (
          <section className="mt-8 grid min-h-64 place-items-center rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
            <div>
              <FiCalendar
                aria-hidden="true"
                className="mx-auto text-4xl text-[#6b21a8]"
              />
              <h2 className="mt-4 text-xl font-bold">
                No attendance recorded yet
              </h2>
              <p className="mt-2 text-sm text-slate-600">
                Your check-ins will appear here after you attend an event.
              </p>
            </div>
          </section>
        ) : (
          <div className="attendance-list mt-8 divide-y divide-slate-200 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            {attendanceHistory.map((attendance) => (
              <article
                className={
                  "attendance-row attendance-row-" +
                  attendanceStatusTone(attendance.status) +
                  " grid gap-4 px-5 py-5 sm:grid-cols-[1fr_auto]"
                }
                key={attendance.id}
              >
                <div>
                  <h2 className="font-semibold">{attendance.eventName}</h2>
                  <p className="mt-1 text-sm text-slate-600">
                    {dateFormatter.format(
                      new Date(
                        attendance.checkedInAt ?? attendance.eventStartsAt,
                      ),
                    )}
                  </p>
                  <p className="mt-2 inline-flex items-center gap-2 text-sm text-slate-500">
                    <FiMapPin aria-hidden="true" />{" "}
                    {attendance.locationName ?? "Church compound"} ·{" "}
                    {attendance.method.toLowerCase()}
                  </p>
                </div>
                <div className="sm:text-right">
                  <AttendanceStatusBadge status={attendance.status} />
                  <p
                    className={
                      "attendance-points mt-2 text-sm font-semibold" +
                      (attendance.pointsAwarded === 0
                        ? " attendance-points-zero"
                        : "")
                    }
                  >
                    {attendance.pointsAwarded} points
                  </p>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
