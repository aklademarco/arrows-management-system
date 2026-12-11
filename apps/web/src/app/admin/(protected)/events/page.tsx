import Link from "next/link";
import {
  FiArrowLeft,
  FiCalendar,
  FiFilter,
  FiMapPin,
  FiX,
} from "react-icons/fi";
import { getAdminResource } from "../registrations/admin-api";
import EventCreateForm from "./event-create-form";

type Event = {
  id: string;
  name: string;
  eventType: string;
  startsAt: string;
  attendanceOpensAt: string;
  attendanceClosesAt: string;
  status: string;
  locationName: string | null;
};

type RecurringDefault = {
  id: string;
  name: string;
  recurrenceRule: "FIRST_SUNDAY" | "EVERY_SUNDAY";
  startsAtLocal: string;
  durationMinutes: number;
  attendanceOpensLocal: string;
  attendanceClosesLocal: string;
  lateAfterLocal: string;
  priority: number;
  isActive: boolean;
  readyToPublish: boolean;
};

type GeofenceSettings = {
  locationName: string;
  latitude: number;
  longitude: number;
  geofenceRadiusMeters: number;
  maximumAccuracyMeters: number;
};

export default async function EventsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; from?: string; to?: string }>;
}) {
  const parameters = await searchParams;
  const query = new URLSearchParams();
  if (parameters.status) query.set("status", parameters.status);
  if (parameters.from) query.set("from", parameters.from);
  if (parameters.to) query.set("to", parameters.to);
  const [events, recurringDefaults, geofenceSettings] = await Promise.all([
    getAdminResource<Event[]>(`/events?${query.toString()}`),
    getAdminResource<RecurringDefault[]>("/events/recurring-defaults"),
    getAdminResource<GeofenceSettings>("/events/geofence-settings"),
  ]);
  const hasFilters = query.size > 0;

  return (
    <main className="min-h-screen bg-[#e9edee] px-5 py-8 text-[#252b2d]">
      <div className="mx-auto max-w-7xl">
        <Link
          className="inline-flex items-center gap-2 font-semibold text-[#527193]"
          href="/admin/dashboard"
        >
          <FiArrowLeft aria-hidden="true" />
          Back to dashboard
        </Link>
        <header className="mt-6">
          <p className="text-sm font-semibold uppercase tracking-[0.16em] text-[#527193]">
            Attendance operations
          </p>
          <h1 className="mt-2 text-3xl font-bold">Events</h1>
          <p className="mt-2 text-slate-600">
            Schedule an event and define when eligible members may check in.
          </p>
        </header>

        <section className="mt-8 rounded-xl border border-violet-400/20 bg-[#e1eafa] p-5">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#527193]">
                Automatic schedule
              </p>
              <h2 className="mt-1 text-xl font-bold">
                Default Sunday services
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                A specially scheduled event replaces the default for that
                Sunday.
              </p>
            </div>
            {recurringDefaults.every((service) => service.readyToPublish) ? (
              <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
                Active all year
              </span>
            ) : (
              <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800">
                Not visible to members
              </span>
            )}
          </div>
          {recurringDefaults.some((service) => !service.readyToPublish) ? (
            <p
              className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm font-semibold text-amber-900"
              role="status"
            >
              These services are not being scheduled for members yet.{" "}
              <Link className="underline" href="/admin/geofence">
                Save the church check-in location
              </Link>{" "}
              to start them.
            </p>
          ) : null}
          <div className="mt-5 grid gap-3 md:grid-cols-2">
            {recurringDefaults.map((service) => {
              const [startHour, startMinute] = service.startsAtLocal
                .split(":")
                .map(Number);
              const endTotal =
                startHour * 60 + startMinute + service.durationMinutes;
              const endsAtLocal = `${String(Math.floor(endTotal / 60) % 24).padStart(2, "0")}:${String(endTotal % 60).padStart(2, "0")}`;
              return (
                <article
                  className="rounded-[1.5rem] border border-[#dce3e4] bg-white/70 p-4"
                  key={service.id}
                >
                  <h3 className="font-semibold text-slate-900">{service.name}</h3>
                  <p className="mt-2 text-sm text-slate-700">
                    {service.recurrenceRule === "FIRST_SUNDAY"
                      ? "Every first Sunday"
                      : "Every other Sunday"}
                  </p>
                  <dl className="mt-3 grid gap-1 text-sm text-slate-600">
                    <div className="flex justify-between gap-3">
                      <dt>Service</dt>
                      <dd className="font-semibold text-slate-800">
                        {service.startsAtLocal} – {endsAtLocal}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt>Attendance</dt>
                      <dd className="font-semibold text-slate-800">
                        {service.attendanceOpensLocal} –{" "}
                        {service.attendanceClosesLocal}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt>Late after</dt>
                      <dd className="font-semibold text-slate-800">
                        {service.lateAfterLocal}
                      </dd>
                    </div>
                  </dl>
                </article>
              );
            })}
          </div>
        </section>

        <section className="mt-8 rounded-[1.5rem] border border-[#dce3e4] bg-white/70 py-6">
          <div className="max-w-5xl px-5">
            <h2 className="text-xl font-bold">Schedule event</h2>
            <EventCreateForm>
              <label className="grid gap-1 text-sm font-semibold">
                Event name
                <input
                  className="h-11 rounded-lg border border-[#d4dcdd] px-3 font-normal"
                  name="name"
                  required
                />
              </label>
              <label className="grid gap-1 text-sm font-semibold">
                Event type
                <select
                  className="h-11 rounded-lg border border-[#d4dcdd] bg-white/70 px-3 font-normal"
                  name="eventType"
                >
                  <option value="YOUTH_SERVICE">Youth service</option>
                  <option value="MEETING">Meeting</option>
                  <option value="OUTREACH">Outreach</option>
                </select>
              </label>
              <label className="grid gap-1 text-sm font-semibold">
                Location
                <input
                  className="h-11 rounded-lg border border-[#d4dcdd] px-3 font-normal"
                  defaultValue={geofenceSettings.locationName}
                  name="locationName"
                />
              </label>
              <label className="grid gap-1 text-sm font-semibold">
                Starts
                <input
                  className="h-11 rounded-lg border border-[#d4dcdd] px-3 font-normal"
                  name="startsAt"
                  type="datetime-local"
                  required
                />
              </label>
              <label className="grid gap-1 text-sm font-semibold">
                Ends
                <input
                  className="h-11 rounded-lg border border-[#d4dcdd] px-3 font-normal"
                  name="endsAt"
                  type="datetime-local"
                  required
                />
              </label>
              <label className="grid gap-1 text-sm font-semibold">
                Attendance opens
                <input
                  className="h-11 rounded-lg border border-[#d4dcdd] px-3 font-normal"
                  name="attendanceOpensAt"
                  type="datetime-local"
                  required
                />
              </label>
              <label className="grid gap-1 text-sm font-semibold">
                Early until
                <input
                  className="h-11 rounded-lg border border-[#d4dcdd] px-3 font-normal"
                  name="earlyUntil"
                  type="datetime-local"
                />
              </label>
              <label className="grid gap-1 text-sm font-semibold">
                Late after
                <input
                  className="h-11 rounded-lg border border-[#d4dcdd] px-3 font-normal"
                  name="lateAfter"
                  type="datetime-local"
                  required
                />
              </label>
              <label className="grid gap-1 text-sm font-semibold">
                Attendance closes
                <input
                  className="h-11 rounded-lg border border-[#d4dcdd] px-3 font-normal"
                  name="attendanceClosesAt"
                  type="datetime-local"
                  required
                />
              </label>
              <input
                name="latitude"
                type="hidden"
                value={geofenceSettings.latitude}
              />
              <input
                name="longitude"
                type="hidden"
                value={geofenceSettings.longitude}
              />
              <label className="grid gap-1 text-sm font-semibold">
                Boundary radius (m)
                <input
                  className="h-11 rounded-lg border border-[#d4dcdd] px-3 font-normal"
                  defaultValue={geofenceSettings.geofenceRadiusMeters}
                  min="1"
                  name="geofenceRadiusMeters"
                  type="number"
                  required
                />
              </label>
              <label className="grid gap-1 text-sm font-semibold">
                Maximum GPS error (m)
                <input
                  className="h-11 rounded-lg border border-[#d4dcdd] px-3 font-normal"
                  defaultValue={geofenceSettings.maximumAccuracyMeters}
                  min="1"
                  name="maximumAccuracyMeters"
                  type="number"
                  required
                />
              </label>
              <label className="grid gap-1 text-sm font-semibold md:col-span-2 lg:col-span-3">
                Description
                <textarea
                  className="min-h-24 rounded-lg border border-[#d4dcdd] p-3 font-normal"
                  name="description"
                />
              </label>
            </EventCreateForm>
          </div>
        </section>

        <section className="mt-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="text-xl font-bold">Event directory</h2>
              <p className="mt-1 text-sm text-slate-600">
                {events.length} matching event{events.length === 1 ? "" : "s"}
              </p>
            </div>
          </div>
          <form className="mt-4 grid gap-3 rounded-[1.5rem] border border-[#dce3e4] bg-white/70 p-4 md:grid-cols-[13rem_1fr_1fr_auto_auto]">
            <select
              className="h-11 rounded-lg border border-[#d4dcdd] px-3"
              defaultValue={parameters.status ?? ""}
              name="status"
            >
              <option value="">All statuses</option>
              <option value="DRAFT">Draft</option>
              <option value="SCHEDULED">Scheduled</option>
              <option value="ACTIVE">Active</option>
              <option value="COMPLETED">Completed</option>
              <option value="CANCELLED">Cancelled</option>
            </select>
            <label className="grid gap-1 text-xs font-semibold text-slate-600">
              <span>From</span>
              <input
                className="h-11 rounded-lg border border-[#d4dcdd] px-3"
                defaultValue={parameters.from}
                name="from"
                type="date"
              />
            </label>
            <label className="grid gap-1 text-xs font-semibold text-slate-600">
              <span>To</span>
              <input
                className="h-11 rounded-lg border border-[#d4dcdd] px-3"
                defaultValue={parameters.to}
                name="to"
                type="date"
              />
            </label>
            <button className="inline-flex h-11 items-center justify-center gap-2 self-end rounded-lg bg-slate-100 px-4 font-semibold text-slate-950 hover:bg-white">
              <FiFilter /> Filter
            </button>
            {hasFilters ? (
              <Link
                className="inline-flex h-11 items-center justify-center gap-2 self-end rounded-lg border border-[#dce3e4] px-4 text-sm font-semibold text-slate-700 hover:border-[#bcc9cc]"
                href="/admin/events"
              >
                <FiX /> Clear
              </Link>
            ) : null}
          </form>
          {events.length === 0 ? (
            <div className="mt-4 grid min-h-48 place-items-center rounded-xl border border-dashed border-[#d4dcdd] bg-white/70 text-center">
              <div>
                <FiCalendar className="mx-auto text-4xl text-[#527193]" />
                <p className="mt-3 font-semibold">No events match these filters</p>
              </div>
            </div>
          ) : (
            <div className="mt-4 divide-y divide-[#e1e7e8] rounded-[1.5rem] border border-[#dce3e4] bg-white/70">
              {events.map((event) => (
                <article
                  className="grid gap-3 px-5 py-5 md:grid-cols-[1fr_auto]"
                  key={event.id}
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <FiCalendar
                        className="text-[#527193]"
                        aria-hidden="true"
                      />
                      <h3 className="font-semibold">{event.name}</h3>
                    </div>
                    <p className="mt-2 text-sm text-slate-600">
                      {new Intl.DateTimeFormat("en-GH", {
                        dateStyle: "medium",
                        timeStyle: "short",
                      }).format(new Date(event.startsAt))}
                    </p>
                    <p className="mt-1 flex items-center gap-2 text-sm text-slate-600">
                      <FiMapPin aria-hidden="true" />
                      {event.locationName ?? "No location"}
                    </p>
                    <Link
                      className="mt-3 inline-flex text-sm font-semibold text-[#527193]"
                      href={`/admin/events/${event.id}`}
                    >
                      Manage event
                    </Link>
                  </div>
                  <span
                    className={`h-fit rounded-full border px-3 py-1 text-xs font-semibold ${event.status === "CANCELLED" ? "border-rose-400/20 bg-rose-50 text-rose-700" : event.status === "COMPLETED" ? "border-emerald-400/20 bg-emerald-50 text-emerald-700" : event.status === "ACTIVE" ? "border-cyan-400/20 bg-cyan-400/10 text-cyan-700" : "border-violet-400/20 bg-[#e1eafa] text-[#426b9f]"}`}
                  >
                    {event.status}
                  </span>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
