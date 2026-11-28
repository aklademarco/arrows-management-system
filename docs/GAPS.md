# ACMS Development Gaps

**Audit date:** 22 November 2026
**Branch audited:** `security/rate-limiting` at `7f5e62a`
**Priority:** functional requirements first, then security and operations.

This document lists what ACMS is missing compared with the documented roadmap
(`ROADMAP.md`, `PHASE_TWO_PLAN.md`) and with established church management
systems (Planning Center, Breeze, ChurchSuite, Rock RMS, ChMeetings). Each gap
gives the evidence found in the code, so it can be checked.

## Where ACMS stands

Strong, and in some cases ahead of the alternatives:

- Location-based (geofence) attendance with manual fallback and finalization
- Absence requests and a pastoral-care queue raised by repeated absences
- Individual and department leaderboards and streaks
- Scoped leadership messaging with SMS (Hubtel), push and in-app delivery
- Church feed with comments, reactions and moderation
- Informational events with Google Calendar and `.ics` export
- Liturgy templates, live service timer and projection view
- Audit logs and attendance reports (PDF, CSV, scheduled email)

The test suites pass (API 241, web 118). Lint has 4 warnings and no errors.

## The core problem

**ACMS models a workforce of app users, not a congregation.**

`member_profiles.user_id` is `NOT NULL` and `users` requires an email and a
password hash. A person exists in ACMS only if they registered, verified an
email and were approved. That excludes:

- Children
- First-time visitors
- Elderly members and others without a smartphone or email address
- Family members of registered members

Every established church management system starts from a **person record**
(which may or may not have a login), grouped into **households**. Many of the
functional gaps below depend on fixing this first.

---

## Part 1: Functional gaps

Priority: **P0** blocks basic church-management use, **P1** expected by most
churches, **P2** valuable later.

### F1. Person records without login accounts (P0)

- **Evidence:** `apps/api/src/database/schema.ts`: `memberProfiles.userId` is
  `.notNull().unique()`; `users.email` and `users.passwordHash` are `.notNull()`.
- **Gap:** Admins cannot add a person who has no email or does not use the app.
- **Fix:** Make `user_id` nullable on the profile (or introduce a `people`
  table that profiles and users reference). Add an admin "Add person" flow and
  a "Invite to app" action that links a login later. Attendance, departments
  and pastoral care should reference the person, not the user.

### F2. Households and family relationships (P0)

- **Evidence:** no household, family or relationship table in the schema.
- **Gap:** No family view, no shared address or contact, no parent–child link.
  Child check-in, family giving statements and household mailings depend on it.
- **Fix:** `households` and `household_members` (role: head, spouse, child,
  other). Show household on member detail pages.

### F3. Visitor and first-timer intake and follow-up (P0)

- **Evidence:** the only way in is `/register` followed by admin approval.
- **Gap:** No guest card or welcome form, no first-timer list, no assigned
  follow-up. This is one of the most-used features in other systems.
- **Fix:** A public or usher-operated visitor form that creates a person with
  status `VISITOR`. Reuse the pastoral follow-up model to assign and track
  follow-up, with a "converted to member" outcome.

### F4. Small groups or cell groups (P1)

- **Evidence:** commit `3a4dae7` added `small_groups`, `group_memberships`,
  `group_meetings` and `group_attendance_records` to `schema.ts`, but there is
  **no migration**, no API module and no UI. The schema and database have
  drifted.
- **Fix:** Either remove the tables from the schema or finish the feature
  (migration, `groups` module, leader and member pages). Group attendance
  should not affect service leaderboards unless that is agreed.

### F5. Online giving: tithe and offertory (P1)

- **Evidence:** no giving, payment or contribution code. Milestone E in
  `PHASE_TWO_PLAN.md` is not started.
- **Blocked by:** choice of mobile money provider and networks, settlement
  account, and who gets finance access.
- **Note:** mobile money giving would set ACMS apart. Most international
  systems are built around cards and bank transfers.
- **Also missing:** recording **cash and envelope offerings** taken during
  service, pledges and campaigns (building fund, harvest), and yearly giving
  statements. In many churches cash recording matters more than online giving.

### F6. Volunteer rotas and service scheduling (P1)

- **Evidence:** departments and leaders exist, but nothing schedules who serves
  on which date.
- **Gap:** Leaders cannot build a rota (ushers, choir, media), members cannot
  accept or decline, and nobody gets reminders.
- **Fix:** `serving_slots` per event and department, with assignment,
  accept/decline and reminder notifications. Builds on the existing events and
  push infrastructure.

### F7. Event registration and RSVP (P1)

- **Evidence:** `PHASE_TWO_PLAN.md` explicitly excludes RSVP from informational
  events.
- **Gap:** No headcount for conferences, retreats, youth camps or programmes,
  no capacity limits, no guest registration.
- **Fix:** Optional registration on informational events, with capacity and an
  attendee list. Paid registration can wait for giving (F5).

### F8. Bulk import of existing members (P1)

- **Evidence:** `members-spreadsheet.ts` exports only. No import endpoint.
- **Gap:** A church moving from paper or Excel must type every member in by
  hand, or ask each person to register. This is the first thing a new church
  needs on day one.
- **Fix:** CSV and Excel import with column mapping, validation preview,
  duplicate detection by phone and email, and an audit record. Depends on F1.

### F9. Bible reader and daily verse (P1)

- **Evidence:** not started. Milestone D in `PHASE_TWO_PLAN.md`.
- **Blocked by:** choice of translation and content source, and checking its
  licence.

### F10. Custom fields and configurable forms (P2)

- **Gap:** The profile has fixed columns. Churches often need to record
  baptism date, marital status, occupation, membership class completion, etc.
- **Fix:** Start with a fixed set of common church fields (baptism date,
  marital status, wedding anniversary, membership date, occupation). Add
  admin-defined custom fields later.

### F11. Membership journey and milestones (P2)

- **Gap:** No record of baptism, membership class, confirmation, child
  dedication or transfers in and out.
- **Fix:** A `milestones` table per person with type, date and officiant.

### F12. Wider reports and dashboards (P2)

- **Evidence:** `reports.controller.ts` exposes only `attendance-summary` and
  `attendance.csv`.
- **Gap:** No growth report (new members and visitors over time), retention,
  department strength, giving summaries, or birthday and anniversary lists.
  `dateOfBirth` is stored but nothing uses it.
- **Fix:** Add reports as each feature above lands. A birthday and anniversary
  list with optional greetings is a quick win.

### F13. Email broadcast to members (P2)

- **Gap:** Leadership messages go out by SMS, push and in-app, but not email.
  Resend is already set up for transactional email.
- **Fix:** Add email as a delivery channel for leadership messages, with
  unsubscribe handling.

### F14. Children's ministry check-in (P2)

- **Gap:** No child check-in with security labels or pickup codes.
- **Depends on:** F1 and F2.
- **Fix:** Only after households exist. Needs a careful safeguarding design.

### F15. Later scope (not blocking)

Facility and room booking, sermon archive, church website pages, accounting
(expenses and budgets), multi-branch support, native mobile apps.

### Manual checks still outstanding

From `ROADMAP.md` and `LAUNCH_CHECKLIST.md`. These need real people and devices:

- Check-in on Android Chrome and iPhone Safari, including location denied,
  weak GPS, outside the geofence and duplicate attempts
- Registration-to-approval end to end
- Media computer and projector test of the live service view
- Pilot rehearsal and training for admins and two department leaders

---

## Part 2: Security and operations gaps

To be tackled after the functional work above.

### S1. Vulnerable dependencies (critical)

`pnpm audit --prod` reports **6 critical, 24 high, 19 moderate, 3 low**.

| Package | Severity | Fixed in | Path |
| --- | --- | --- | --- |
| `next` 16.3.1 | 5 critical, 2 high | ≥ 16.4.1 | `apps/web` |
| `proxy-addr` | critical | ≥ 2.0.8 | API (Express) |
| `multer` | high | ≥ 2.5.0 | API uploads |
| `body-parser` | high | ≥ 2.4.0 | API (Express) |
| `sharp` | high | ≥ 0.35.5 | `apps/web` |
| `zod`, `nanoid`, `browserslist`, `brace-expansion`, `@grpc/grpc-js`, `re2js`, `source-map-js` | high | see audit | transitive |

### S2. Database tests do not run in CI

`feed.database.spec.ts`, `events.database.spec.ts` and
`notification-workflows.database.spec.ts` are skipped without `DATABASE_URL`
(23 tests). `.github/workflows/ci.yml` has no Postgres service. Add one, run
the migrations, and run these suites in CI.

### S3. No error monitoring or uptime checks

No Sentry, structured logging or uptime check exists. Add error monitoring for
the API and web app, plus an uptime check against `/api/v1/health`.

### S4. Backups and rollback

`DEPLOYMENT.md` documents a manual `pg_dump` only. Add a scheduled backup with
retention and off-server copies, perform and record one restore test, and
write a migration and application rollback procedure.

### S5. Local build hygiene

- `pnpm typecheck` fails locally because of an empty, stale
  `apps/web/.next/dev/types/routes.d.ts`. Delete `.next` and keep `.next/dev`
  out of the `tsconfig` include list. CI is not affected.
- 4 lint warnings: 3 unused icon imports and a ref used in an effect cleanup
  in the check-in component.
- Local `main` is behind `origin/main`, and work is happening on the
  long-lived `security/rate-limiting` branch. Branch from an updated `main`
  for each fix.

### S6. Out-of-date launch documents

`LAUNCH_CHECKLIST.md` still lists rate limiting as missing (it now exists in
`common/security/`) and says migrations go up to `0017` (they go up to `0039`).
The roadmap snapshot is dated August 2026.

---

## Suggested order

1. **F1 + F2**: person records without logins, and households. Most other
   gaps depend on them.
2. **F8**: bulk import, so a real congregation can be loaded.
3. **F3**: visitor intake and follow-up.
4. **F4**: decide on small groups. Finish the feature or remove the tables.
5. **F6 + F7**: rotas and event registration.
6. **F5 + F9**: giving and Bible, as soon as their decisions are made. Start
   payment-provider onboarding now because it takes the longest.
7. **F10–F14**: remaining functional work.
8. **S1–S6**: security and operations. **S1 should not wait for a public
   launch.** The critical `next` advisories affect any internet-facing deploy.
