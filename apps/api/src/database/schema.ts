import {
  check,
  boolean,
  date,
  index,
  inet,
  pgEnum,
  pgTable,
  time,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
  varchar,
  text,
  integer,
  numeric,
  jsonb,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

export const accountStatus = pgEnum('account_status', [
  'PENDING_APPROVAL',
  'ACTIVE',
  'REJECTED',
  'SUSPENDED',
  'ARCHIVED',
]);

export const membershipStatus = pgEnum('membership_status', [
  'ACTIVE',
  'INACTIVE',
  'ON_LEAVE',
  'ARCHIVED',
]);

export const eventStatus = pgEnum('event_status', [
  'DRAFT',
  'SCHEDULED',
  'ACTIVE',
  'CANCELLED',
  'COMPLETED',
]);

export const attendanceStatus = pgEnum('attendance_status', [
  'EARLY',
  'ON_TIME',
  'LATE',
  'ABSENT',
  'EXCUSED',
]);

export const attendanceMethod = pgEnum('attendance_method', [
  'GEOLOCATION',
  'MANUAL',
  'SYSTEM',
]);

export const accountActionTokenType = pgEnum('account_action_token_type', [
  'EMAIL_VERIFICATION',
  'PASSWORD_RESET',
]);

export const attendancePunctualityStatus = pgEnum(
  'attendance_punctuality_status',
  ['EARLY', 'ON_TIME', 'LATE'],
);

export const absenceRequestStatus = pgEnum('absence_request_status', [
  'PENDING',
  'APPROVED',
  'REJECTED',
  'NEEDS_CLARIFICATION',
  'CANCELLED',
]);

export const leaderboardSubjectType = pgEnum('leaderboard_subject_type', [
  'MEMBER',
  'DEPARTMENT',
]);

export const ministryContentType = pgEnum('ministry_content_type', [
  'PUBLICITY_FLYER',
  'SONG_LIST',
]);
export const ministryContentStatus = pgEnum('ministry_content_status', [
  'DRAFT',
  'SENT',
  'ACKNOWLEDGED',
  'COMPLETED',
  'CANCELLED',
]);
export const messageAudience = pgEnum('message_audience', [
  'CHURCH',
  'DEPARTMENT',
  'MEMBER',
]);
export const smsDeliveryStatus = pgEnum('sms_delivery_status', [
  'NOT_REQUESTED',
  'QUEUED',
  'SENT',
  'DELIVERED',
  'FAILED',
]);
export const attendanceReportDeliveryStatus = pgEnum(
  'attendance_report_delivery_status',
  ['QUEUED', 'SENT', 'FAILED'],
);
export const liturgyItemStatus = pgEnum('liturgy_item_status', [
  'PENDING',
  'ACTIVE',
  'PAUSED',
  'COMPLETED',
  'SKIPPED',
]);

export const smallGroupMeetingDay = pgEnum('small_group_meeting_day', [
  'MONDAY',
  'TUESDAY',
  'WEDNESDAY',
  'THURSDAY',
  'FRIDAY',
  'SATURDAY',
  'SUNDAY',
]);

export const groupMeetingStatus = pgEnum('group_meeting_status', [
  'SCHEDULED',
  'COMPLETED',
  'CANCELLED',
]);

export const groupAttendanceStatus = pgEnum('group_attendance_status', [
  'PRESENT',
  'ABSENT',
  'EXCUSED',
]);

export const pastoralFollowUpMethod = pgEnum('pastoral_follow_up_method', [
  'CALL',
  'MESSAGE',
  'VISIT',
  'IN_PERSON',
  'OTHER',
]);
export const pastoralFollowUpOutcome = pgEnum('pastoral_follow_up_outcome', [
  'NO_RESPONSE',
  'REACHED',
  'NEEDS_PRAYER',
  'NEEDS_VISIT',
  'SICK',
  'TRAVELLING',
  'RETURNING_SOON',
  'CARE_COMPLETED',
]);
export const pastoralCareRequestType = pgEnum('pastoral_care_request_type', [
  'MESSAGE',
  'PRAYER_REQUEST',
]);
export const pastoralCareRequestStatus = pgEnum(
  'pastoral_care_request_status',
  ['NEW', 'IN_REVIEW', 'RESOLVED'],
);

export const announcementKind = pgEnum('announcement_kind', [
  'ANNOUNCEMENT',
  'EVENT',
]);

export const feedReaction = pgEnum('feed_reaction', ['LIKE', 'AMEN', 'LOVE']);

export const commentReportStatus = pgEnum('comment_report_status', [
  'OPEN',
  'HIDDEN',
  'DISMISSED',
]);

export const reviewDecision = pgEnum('review_decision', [
  'APPROVED',
  'REJECTED',
]);

export const churches = pgTable('churches', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: varchar('name', { length: 150 }).notNull(),
  slug: varchar('slug', { length: 100 }).notNull().unique(),
  timezone: varchar('timezone', { length: 60 })
    .notNull()
    .default('Africa/Accra'),
});

export const users = pgTable(
  'users',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    churchId: uuid('church_id')
      .notNull()
      .references(() => churches.id),
    email: varchar('email', { length: 255 }).notNull(),
    phone: varchar('phone', { length: 30 }),
    passwordHash: text('password_hash').notNull(),
    accountStatus: accountStatus('account_status')
      .notNull()
      .default('PENDING_APPROVAL'),
    emailVerifiedAt: timestamp('email_verified_at', { withTimezone: true }),
    lastLoginAt: timestamp('last_login_at', { withTimezone: true }),
    failedLoginAttempts: integer('failed_login_attempts').notNull().default(0),
    lockedUntil: timestamp('locked_until', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex('users_email_unique').on(table.email),
    uniqueIndex('users_phone_unique')
      .on(table.phone)
      .where(sql`${table.phone} is not null`),
    index('users_account_status_idx').on(table.accountStatus),
  ],
);

export const roles = pgTable('roles', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: varchar('name', { length: 50 }).notNull().unique(),
  description: varchar('description', { length: 255 }),
});

export const userRoles = pgTable(
  'user_roles',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    roleId: uuid('role_id')
      .notNull()
      .references(() => roles.id),
    assignedAt: timestamp('assigned_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex('user_roles_user_role_unique').on(table.userId, table.roleId),
    index('user_roles_user_idx').on(table.userId),
  ],
);

export const accountReviews = pgTable('account_reviews', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id')
    .notNull()
    .references(() => users.id),
  reviewedBy: uuid('reviewed_by')
    .notNull()
    .references(() => users.id),
  previousStatus: accountStatus('previous_status').notNull(),
  newStatus: accountStatus('new_status').notNull(),
  decision: reviewDecision('decision').notNull(),
  reason: text('reason'),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const auditLogs = pgTable(
  'audit_logs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    churchId: uuid('church_id')
      .notNull()
      .references(() => churches.id),
    actorUserId: uuid('actor_user_id').references(() => users.id),
    action: varchar('action', { length: 120 }).notNull(),
    entityType: varchar('entity_type', { length: 100 }).notNull(),
    entityId: uuid('entity_id'),
    previousData: jsonb('previous_data'),
    newData: jsonb('new_data'),
    metadata: jsonb('metadata'),
    requestedIp: inet('ip_address'),
    userAgent: text('user_agent'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index('audit_logs_actor_created_idx').on(
      table.actorUserId,
      table.createdAt,
    ),
    index('audit_logs_entity_idx').on(table.entityType, table.entityId),
  ],
);

export const departments = pgTable(
  'departments',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    churchId: uuid('church_id')
      .notNull()
      .references(() => churches.id),
    name: varchar('name', { length: 120 }).notNull(),
    slug: varchar('slug', { length: 120 }).notNull(),
    description: text('description'),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex('departments_church_slug_unique').on(
      table.churchId,
      table.slug,
    ),
  ],
);

export const memberProfiles = pgTable('member_profiles', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id')
    .notNull()
    .unique()
    .references(() => users.id),
  firstName: varchar('first_name', { length: 100 }).notNull(),
  lastName: varchar('last_name', { length: 100 }).notNull(),
  otherNames: varchar('other_names', { length: 150 }),
  dateOfBirth: date('date_of_birth'),
  homeAddress: varchar('home_address', { length: 300 }),
  closestLandmark: varchar('closest_landmark', { length: 200 }),
  occupation: varchar('occupation', { length: 120 }),
  profilePhotoUrl: text('profile_photo_url'),
  directoryBio: varchar('directory_bio', { length: 300 }),
  directoryVisible: boolean('directory_visible').notNull().default(true),
  directoryPhoneVisible: boolean('directory_phone_visible')
    .notNull()
    .default(false),
  skills: text('skills')
    .array()
    .notNull()
    .default(sql`'{}'::text[]`),
  requestedDepartmentId: uuid('requested_department_id').references(
    () => departments.id,
  ),
  membershipStatus: membershipStatus('membership_status')
    .notNull()
    .default('ACTIVE'),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const events = pgTable(
  'events',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    churchId: uuid('church_id')
      .notNull()
      .references(() => churches.id),
    name: varchar('name', { length: 180 }).notNull(),
    eventType: varchar('event_type', { length: 80 }).notNull(),
    recurringTemplateId: uuid('recurring_template_id').references(
      () => recurringServiceTemplates.id,
    ),
    description: text('description'),
    startsAt: timestamp('starts_at', { withTimezone: true }).notNull(),
    endsAt: timestamp('ends_at', { withTimezone: true }).notNull(),
    attendanceOpensAt: timestamp('attendance_opens_at', {
      withTimezone: true,
    }).notNull(),
    attendanceClosesAt: timestamp('attendance_closes_at', {
      withTimezone: true,
    }).notNull(),
    earlyUntil: timestamp('early_until', { withTimezone: true }),
    lateAfter: timestamp('late_after', { withTimezone: true }).notNull(),
    locationName: varchar('location_name', { length: 180 }),
    latitude: numeric('latitude', { precision: 9, scale: 6 }).notNull(),
    longitude: numeric('longitude', { precision: 9, scale: 6 }).notNull(),
    geofenceRadiusMeters: integer('geofence_radius_meters').notNull(),
    maximumAccuracyMeters: integer('maximum_accuracy_meters')
      .notNull()
      .default(50),
    status: eventStatus('status').notNull().default('DRAFT'),
    createdBy: uuid('created_by')
      .notNull()
      .references(() => users.id),
    cancelledAt: timestamp('cancelled_at', { withTimezone: true }),
    cancelledBy: uuid('cancelled_by').references(() => users.id),
    cancellationReason: text('cancellation_reason'),
    attendanceFinalizedAt: timestamp('attendance_finalized_at', {
      withTimezone: true,
    }),
    attendanceFinalizedBy: uuid('attendance_finalized_by').references(
      () => users.id,
    ),
    attendanceReportsQueuedAt: timestamp('attendance_reports_queued_at', {
      withTimezone: true,
    }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex('events_recurring_template_start_unique').on(
      table.recurringTemplateId,
      table.startsAt,
    ),
    index('events_status_start_idx').on(table.status, table.startsAt),
    index('events_attendance_window_idx').on(
      table.attendanceOpensAt,
      table.attendanceClosesAt,
    ),
  ],
);

export const eventDepartments = pgTable(
  'event_departments',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    eventId: uuid('event_id')
      .notNull()
      .references(() => events.id),
    departmentId: uuid('department_id')
      .notNull()
      .references(() => departments.id),
    isRequired: boolean('is_required').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex('event_departments_event_department_unique').on(
      table.eventId,
      table.departmentId,
    ),
    index('event_departments_event_idx').on(table.eventId),
    index('event_departments_department_idx').on(table.departmentId),
  ],
);

export const recurringServiceTemplates = pgTable(
  'recurring_service_templates',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    churchId: uuid('church_id')
      .notNull()
      .references(() => churches.id),
    name: varchar('name', { length: 180 }).notNull(),
    recurrenceRule: varchar('recurrence_rule', { length: 40 }).notNull(),
    startsAtLocal: varchar('starts_at_local', { length: 5 }).notNull(),
    durationMinutes: integer('duration_minutes').notNull(),
    attendanceOpensLocal: varchar('attendance_opens_local', {
      length: 5,
    }).notNull(),
    attendanceClosesLocal: varchar('attendance_closes_local', {
      length: 5,
    }).notNull(),
    lateAfterLocal: varchar('late_after_local', { length: 5 }).notNull(),
    priority: integer('priority').notNull().default(0),
    isActive: boolean('is_active').notNull().default(true),
    locationName: varchar('location_name', { length: 180 }),
    latitude: numeric('latitude', { precision: 9, scale: 6 }),
    longitude: numeric('longitude', { precision: 9, scale: 6 }),
    geofenceRadiusMeters: integer('geofence_radius_meters'),
    maximumAccuracyMeters: integer('maximum_accuracy_meters')
      .notNull()
      .default(50),
    createdBy: uuid('created_by').references(() => users.id),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex('recurring_service_templates_church_name_unique').on(
      table.churchId,
      table.name,
    ),
    index('recurring_service_templates_church_active_idx').on(
      table.churchId,
      table.isActive,
      table.priority,
    ),
  ],
);

export const attendanceRecords = pgTable(
  'attendance_records',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    eventId: uuid('event_id')
      .notNull()
      .references(() => events.id),
    memberId: uuid('member_id')
      .notNull()
      .references(() => memberProfiles.id),
    status: attendanceStatus('status').notNull(),
    method: attendanceMethod('method').notNull(),
    // punctualityStatus intentionally kept separate from `status`:
    // `status` is the *current, possibly-corrected* outcome (can become
    // ABSENT/EXCUSED via finalization or admin correction), while
    // `punctualityStatus` preserves what actually happened at arrival
    // (EARLY/ON_TIME/LATE) and is never touched by later corrections.
    // NOTE: this requires a service-layer fix — checkIn() and markManual()
    // currently do not populate this column. Flagging so it isn't
    // silently dropped later; happy to patch the service in the next pass.
    punctualityStatus: attendancePunctualityStatus('punctuality_status'),
    absenceRequestId: uuid('absence_request_id').references(
      () => absenceRequests.id,
    ),
    checkedInAt: timestamp('checked_in_at', { withTimezone: true }),
    latitude: numeric('latitude', { precision: 9, scale: 6 }),
    longitude: numeric('longitude', { precision: 9, scale: 6 }),
    accuracyMeters: numeric('accuracy_meters', {
      precision: 10,
      scale: 2,
    }),
    distanceMeters: numeric('distance_meters', {
      precision: 10,
      scale: 2,
    }),
    withinGeofence: boolean('within_geofence'),
    markedBy: uuid('marked_by').references(() => users.id),
    manualReason: text('manual_reason'),
    reviewNote: text('review_note'),
    pointsAwarded: integer('points_awarded').notNull().default(10),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex('attendance_event_member_unique').on(
      table.eventId,
      table.memberId,
    ),
    index('attendance_member_checked_in_idx').on(
      table.memberId,
      table.checkedInAt,
    ),
    index('attendance_event_status_idx').on(table.eventId, table.status),
  ],
);

export const attendanceReportDeliveries = pgTable(
  'attendance_report_deliveries',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    eventId: uuid('event_id')
      .notNull()
      .references(() => events.id),
    recipientUserId: uuid('recipient_user_id')
      .notNull()
      .references(() => users.id),
    departmentId: uuid('department_id').references(() => departments.id),
    scopeKey: varchar('scope_key', { length: 80 }).notNull(),
    recipientEmail: varchar('recipient_email', { length: 255 }).notNull(),
    recipientName: varchar('recipient_name', { length: 255 }).notNull(),
    status: attendanceReportDeliveryStatus('status')
      .notNull()
      .default('QUEUED'),
    retryCount: integer('retry_count').notNull().default(0),
    attemptedAt: timestamp('attempted_at', { withTimezone: true }),
    nextAttemptAt: timestamp('next_attempt_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    sentAt: timestamp('sent_at', { withTimezone: true }),
    failureReason: text('failure_reason'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex('attendance_report_delivery_unique').on(
      table.eventId,
      table.recipientUserId,
      table.scopeKey,
    ),
    index('attendance_report_delivery_queue_idx').on(
      table.status,
      table.nextAttemptAt,
      table.createdAt,
    ),
  ],
);

export const absenceRequests = pgTable(
  'absence_requests',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    memberId: uuid('member_id')
      .notNull()
      .references(() => memberProfiles.id),
    eventId: uuid('event_id').references(() => events.id),
    startsOn: date('starts_on'),
    endsOn: date('ends_on'),
    reason: varchar('reason', { length: 150 }).notNull(),
    details: text('details'),
    status: absenceRequestStatus('status').notNull().default('PENDING'),
    reviewedBy: uuid('reviewed_by').references(() => users.id),
    reviewNote: text('review_note'),
    reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index('absence_requests_member_status_idx').on(
      table.memberId,
      table.status,
    ),
    index('absence_requests_event_idx').on(table.eventId),
    index('absence_requests_range_idx').on(table.startsOn, table.endsOn),
    check(
      'absence_requests_single_mode',
      sql`(${table.eventId} is not null and ${table.startsOn} is null and ${table.endsOn} is null) or (${table.eventId} is null and ${table.startsOn} is not null and ${table.endsOn} is not null and ${table.endsOn} >= ${table.startsOn})`,
    ),
    check(
      'absence_requests_reason_not_blank',
      sql`char_length(btrim(${table.reason})) > 0`,
    ),
  ],
);

export const pastoralFollowUps = pgTable(
  'pastoral_follow_ups',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    churchId: uuid('church_id')
      .notNull()
      .references(() => churches.id),
    memberId: uuid('member_id')
      .notNull()
      .references(() => memberProfiles.id),
    contactedBy: uuid('contacted_by')
      .notNull()
      .references(() => users.id),
    method: pastoralFollowUpMethod('method').notNull(),
    outcome: pastoralFollowUpOutcome('outcome').notNull(),
    notes: text('notes'),
    contactedAt: timestamp('contacted_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    nextFollowUpOn: date('next_follow_up_on'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index('pastoral_follow_ups_church_contacted_idx').on(
      table.churchId,
      table.contactedAt,
    ),
    index('pastoral_follow_ups_member_contacted_idx').on(
      table.memberId,
      table.contactedAt,
    ),
  ],
);

export const pastoralCareRequests = pgTable(
  'pastoral_care_requests',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    churchId: uuid('church_id')
      .notNull()
      .references(() => churches.id),
    memberId: uuid('member_id')
      .notNull()
      .references(() => memberProfiles.id),
    type: pastoralCareRequestType('type').notNull(),
    subject: varchar('subject', { length: 160 }).notNull(),
    body: text('body').notNull(),
    status: pastoralCareRequestStatus('status').notNull().default('NEW'),
    handledBy: uuid('handled_by').references(() => users.id),
    handledAt: timestamp('handled_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index('pastoral_care_requests_church_status_created_idx').on(
      table.churchId,
      table.status,
      table.createdAt,
    ),
    index('pastoral_care_requests_member_created_idx').on(
      table.memberId,
      table.createdAt,
    ),
    check(
      'pastoral_care_requests_subject_not_blank',
      sql`char_length(btrim(${table.subject})) > 0`,
    ),
    check(
      'pastoral_care_requests_body_not_blank',
      sql`char_length(btrim(${table.body})) > 0`,
    ),
    check(
      'pastoral_care_requests_handler_consistent',
      sql`(${table.status} = 'NEW' and ${table.handledBy} is null and ${table.handledAt} is null) or (${table.status} <> 'NEW' and ${table.handledBy} is not null and ${table.handledAt} is not null)`,
    ),
  ],
);

export const leaderboardEntries = pgTable(
  'leaderboard_entries',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    subjectType: leaderboardSubjectType('subject_type').notNull(),
    memberId: uuid('member_id').references(() => memberProfiles.id),
    departmentId: uuid('department_id').references(() => departments.id),
    eventId: uuid('event_id').references(() => events.id),
    points: integer('points').notNull(),
    reason: varchar('reason', { length: 180 }).notNull(),
    occurredAt: timestamp('occurred_at', { withTimezone: true }).notNull(),
    voidedAt: timestamp('voided_at', { withTimezone: true }),
    voidedBy: uuid('voided_by').references(() => users.id),
    voidReason: text('void_reason'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index('leaderboard_entries_member_period_idx').on(
      table.memberId,
      table.occurredAt,
    ),
    index('leaderboard_entries_department_period_idx').on(
      table.departmentId,
      table.occurredAt,
    ),
    check(
      'leaderboard_entries_one_subject',
      sql`(${table.subjectType} = 'MEMBER' and ${table.memberId} is not null and ${table.departmentId} is null) or (${table.subjectType} = 'DEPARTMENT' and ${table.departmentId} is not null and ${table.memberId} is null)`,
    ),
    check(
      'leaderboard_entries_void_metadata',
      sql`(${table.voidedAt} is null and ${table.voidedBy} is null and ${table.voidReason} is null) or (${table.voidedAt} is not null and ${table.voidReason} is not null and char_length(btrim(${table.voidReason})) > 0)`,
    ),
  ],
);

export const departmentMembers = pgTable(
  'department_members',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    departmentId: uuid('department_id')
      .notNull()
      .references(() => departments.id),
    memberId: uuid('member_id')
      .notNull()
      .references(() => memberProfiles.id),
    joinedAt: date('joined_at').notNull(),
    leftAt: date('left_at'),
    assignedBy: uuid('assigned_by').references(() => users.id),
    endedBy: uuid('ended_by').references(() => users.id),
    endReason: text('end_reason'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index('department_members_department_member_dates_idx').on(
      table.departmentId,
      table.memberId,
      table.joinedAt,
      table.leftAt,
    ),
    index('department_members_member_idx').on(table.memberId),
    check(
      'department_members_valid_date_range',
      sql`${table.leftAt} is null or ${table.leftAt} > ${table.joinedAt}`,
    ),
    check(
      'department_members_valid_end_metadata',
      sql`(${table.leftAt} is null and ${table.endedBy} is null and ${table.endReason} is null) or (${table.leftAt} is not null and ${table.endedBy} is not null and ${table.endReason} is not null and char_length(btrim(${table.endReason})) > 0)`,
    ),
  ],
);

export const primaryDepartmentAssignments = pgTable(
  'primary_department_assignments',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    memberId: uuid('member_id')
      .notNull()
      .references(() => memberProfiles.id),
    departmentMembershipId: uuid('department_membership_id')
      .notNull()
      .references(() => departmentMembers.id),
    startsAt: date('starts_at').notNull(),
    endsAt: date('ends_at'),
    assignedBy: uuid('assigned_by')
      .notNull()
      .references(() => users.id),
    endedBy: uuid('ended_by').references(() => users.id),
    endReason: text('end_reason'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index('primary_department_assignments_member_dates_idx').on(
      table.memberId,
      table.startsAt,
      table.endsAt,
    ),
    index('primary_department_assignments_membership_idx').on(
      table.departmentMembershipId,
    ),
    check(
      'primary_department_assignments_valid_date_range',
      sql`${table.endsAt} is null or ${table.endsAt} >= ${table.startsAt}`,
    ),
    check(
      'primary_department_assignments_valid_end_metadata',
      sql`(${table.endsAt} is null and ${table.endedBy} is null and ${table.endReason} is null) or (${table.endsAt} is not null and ${table.endedBy} is not null and ${table.endReason} is not null and char_length(btrim(${table.endReason})) > 0)`,
    ),
  ],
);

export const departmentLeaders = pgTable(
  'department_leaders',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    departmentId: uuid('department_id')
      .notNull()
      .references(() => departments.id),
    memberId: uuid('member_id')
      .notNull()
      .references(() => memberProfiles.id),
    title: varchar('title', { length: 100 }),
    startsAt: date('starts_at').notNull(),
    endsAt: date('ends_at'),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    revokedBy: uuid('revoked_by').references(() => users.id),
    revocationReason: text('revocation_reason'),
    assignedBy: uuid('assigned_by').references(() => users.id),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex('department_leaders_assignment_unique').on(
      table.departmentId,
      table.memberId,
      table.startsAt,
    ),
    index('department_leaders_member_dates_idx').on(
      table.memberId,
      table.revokedAt,
      table.startsAt,
      table.endsAt,
    ),
    index('department_leaders_department_dates_idx').on(
      table.departmentId,
      table.revokedAt,
      table.startsAt,
      table.endsAt,
    ),
    check(
      'department_leaders_valid_date_range',
      sql`${table.endsAt} is null or ${table.endsAt} >= ${table.startsAt}`,
    ),
    check(
      'department_leaders_valid_revocation',
      sql`(${table.revokedAt} is null and ${table.revokedBy} is null and ${table.revocationReason} is null) or (${table.revokedAt} is not null and ${table.revokedBy} is not null and ${table.revocationReason} is not null and char_length(btrim(${table.revocationReason})) > 0)`,
    ),
  ],
);

export const smallGroups = pgTable(
  'small_groups',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    churchId: uuid('church_id')
      .notNull()
      .references(() => churches.id),
    name: varchar('name', { length: 150 }).notNull(),
    assignedLeaderId: uuid('assigned_leader_id')
      .notNull()
      .references(() => memberProfiles.id),
    meetingDay: smallGroupMeetingDay('meeting_day').notNull(),
    meetingTime: time('meeting_time', { precision: 0 }).notNull(),
    location: varchar('location', { length: 255 }),
    isActive: boolean('is_active').notNull().default(true),
    createdBy: uuid('created_by')
      .notNull()
      .references(() => users.id),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex('small_groups_church_name_unique').on(
      table.churchId,
      sql`lower(${table.name})`,
    ),
    index('small_groups_church_active_idx').on(table.churchId, table.isActive),
    index('small_groups_leader_active_idx').on(
      table.assignedLeaderId,
      table.isActive,
    ),
  ],
);

export const groupMemberships = pgTable(
  'group_memberships',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    groupId: uuid('group_id')
      .notNull()
      .references(() => smallGroups.id),
    memberId: uuid('member_id')
      .notNull()
      .references(() => memberProfiles.id),
    startsOn: date('starts_on').notNull(),
    endsOn: date('ends_on'),
    assignedBy: uuid('assigned_by')
      .notNull()
      .references(() => users.id),
    endedBy: uuid('ended_by').references(() => users.id),
    endReason: text('end_reason'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex('group_memberships_member_current_unique')
      .on(table.memberId)
      .where(sql`${table.endsOn} is null`),
    index('group_memberships_group_dates_idx').on(
      table.groupId,
      table.startsOn,
      table.endsOn,
    ),
    index('group_memberships_member_dates_idx').on(
      table.memberId,
      table.startsOn,
      table.endsOn,
    ),
    check(
      'group_memberships_valid_date_range',
      sql`${table.endsOn} is null or ${table.endsOn} >= ${table.startsOn}`,
    ),
    check(
      'group_memberships_valid_end_metadata',
      sql`(${table.endsOn} is null and ${table.endedBy} is null and ${table.endReason} is null) or (${table.endsOn} is not null and ${table.endedBy} is not null and ${table.endReason} is not null and char_length(btrim(${table.endReason})) > 0)`,
    ),
  ],
);

export const groupMeetings = pgTable(
  'group_meetings',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    groupId: uuid('group_id')
      .notNull()
      .references(() => smallGroups.id),
    meetingDate: date('meeting_date').notNull(),
    status: groupMeetingStatus('status').notNull().default('SCHEDULED'),
    notes: text('notes'),
    createdBy: uuid('created_by')
      .notNull()
      .references(() => users.id),
    cancelledAt: timestamp('cancelled_at', { withTimezone: true }),
    cancelledBy: uuid('cancelled_by').references(() => users.id),
    cancellationReason: text('cancellation_reason'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex('group_meetings_group_date_unique').on(
      table.groupId,
      table.meetingDate,
    ),
    index('group_meetings_group_status_date_idx').on(
      table.groupId,
      table.status,
      table.meetingDate,
    ),
    check(
      'group_meetings_valid_cancellation_metadata',
      sql`(${table.status} = 'CANCELLED' and ${table.cancelledAt} is not null and ${table.cancelledBy} is not null and ${table.cancellationReason} is not null and char_length(btrim(${table.cancellationReason})) between 3 and 1000) or (${table.status} <> 'CANCELLED' and ${table.cancelledAt} is null and ${table.cancelledBy} is null and ${table.cancellationReason} is null)`,
    ),
  ],
);

export const groupAttendanceRecords = pgTable(
  'group_attendance_records',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    meetingId: uuid('meeting_id')
      .notNull()
      .references(() => groupMeetings.id),
    memberId: uuid('member_id')
      .notNull()
      .references(() => memberProfiles.id),
    status: groupAttendanceStatus('status').notNull(),
    markedBy: uuid('marked_by')
      .notNull()
      .references(() => users.id),
    markedAt: timestamp('marked_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex('group_attendance_meeting_member_unique').on(
      table.meetingId,
      table.memberId,
    ),
    index('group_attendance_meeting_status_idx').on(
      table.meetingId,
      table.status,
    ),
    index('group_attendance_member_idx').on(table.memberId),
  ],
);

export const ministryContent = pgTable('ministry_content', {
  id: uuid('id').primaryKey().defaultRandom(),
  churchId: uuid('church_id')
    .notNull()
    .references(() => churches.id),
  senderUserId: uuid('sender_user_id')
    .notNull()
    .references(() => users.id),
  eventId: uuid('event_id').references(() => events.id),
  targetDepartmentId: uuid('target_department_id')
    .notNull()
    .references(() => departments.id),
  type: ministryContentType('type').notNull(),
  status: ministryContentStatus('status').notNull().default('DRAFT'),
  title: varchar('title', { length: 180 }).notNull(),
  instructions: text('instructions'),
  deadlineAt: timestamp('deadline_at', { withTimezone: true }),
  sentAt: timestamp('sent_at', { withTimezone: true }),
  acknowledgedAt: timestamp('acknowledged_at', { withTimezone: true }),
  completedAt: timestamp('completed_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const ministryAttachments = pgTable('ministry_attachments', {
  id: uuid('id').primaryKey().defaultRandom(),
  contentId: uuid('content_id')
    .notNull()
    .references(() => ministryContent.id),
  cloudinaryUrl: text('cloudinary_url').notNull(),
  cloudinaryPublicId: varchar('cloudinary_public_id', {
    length: 255,
  }).notNull(),
  fileName: varchar('file_name', { length: 255 }).notNull(),
  mimeType: varchar('mime_type', { length: 100 }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const ministrySongItems = pgTable('ministry_song_items', {
  id: uuid('id').primaryKey().defaultRandom(),
  contentId: uuid('content_id')
    .notNull()
    .references(() => ministryContent.id),
  position: integer('position').notNull(),
  title: varchar('title', { length: 180 }).notNull(),
  lyrics: text('lyrics'),
  musicalKey: varchar('musical_key', { length: 30 }),
  notes: text('notes'),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const notifications = pgTable(
  'notifications',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    churchId: uuid('church_id')
      .notNull()
      .references(() => churches.id),
    recipientUserId: uuid('recipient_user_id')
      .notNull()
      .references(() => users.id),
    actorUserId: uuid('actor_user_id').references(() => users.id),
    type: varchar('type', { length: 100 }).notNull(),
    title: varchar('title', { length: 180 }).notNull(),
    body: text('body').notNull(),
    link: text('link'),
    ministryContentId: uuid('ministry_content_id').references(
      () => ministryContent.id,
    ),
    deduplicationKey: varchar('deduplication_key', { length: 255 }).unique(),
    eventId: uuid('event_id').references(() => events.id),
    eventStartsAt: timestamp('event_starts_at', { withTimezone: true }),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    pushEnqueuedAt: timestamp('push_enqueued_at', { withTimezone: true }),
    readAt: timestamp('read_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index('notifications_push_pending_idx')
      .on(table.createdAt)
      .where(sql`${table.pushEnqueuedAt} IS NULL`),
    index('notifications_recipient_created_idx').on(
      table.churchId,
      table.recipientUserId,
      table.createdAt,
    ),
  ],
);

export const leadershipMessages = pgTable('leadership_messages', {
  id: uuid('id').primaryKey().defaultRandom(),
  churchId: uuid('church_id')
    .notNull()
    .references(() => churches.id),
  senderUserId: uuid('sender_user_id')
    .notNull()
    .references(() => users.id),
  audience: messageAudience('audience').notNull(),
  title: varchar('title', { length: 180 }).notNull(),
  body: text('body').notNull(),
  smsRequested: boolean('sms_requested').notNull().default(false),
  sentAt: timestamp('sent_at', { withTimezone: true }).notNull().defaultNow(),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const leadershipMessageDepartments = pgTable(
  'leadership_message_departments',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    messageId: uuid('message_id')
      .notNull()
      .references(() => leadershipMessages.id),
    departmentId: uuid('department_id')
      .notNull()
      .references(() => departments.id),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
);

export const leadershipMessageRecipients = pgTable(
  'leadership_message_recipients',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    messageId: uuid('message_id')
      .notNull()
      .references(() => leadershipMessages.id),
    recipientUserId: uuid('recipient_user_id')
      .notNull()
      .references(() => users.id),
    phoneSnapshot: varchar('phone_snapshot', { length: 30 }),
    readAt: timestamp('read_at', { withTimezone: true }),
    smsStatus: smsDeliveryStatus('sms_status')
      .notNull()
      .default('NOT_REQUESTED'),
    smsProviderId: varchar('sms_provider_id', { length: 255 }),
    smsAttemptedAt: timestamp('sms_attempted_at', { withTimezone: true }),
    smsRetryCount: integer('sms_retry_count').notNull().default(0),
    smsNextAttemptAt: timestamp('sms_next_attempt_at', { withTimezone: true }),
    smsDeliveredAt: timestamp('sms_delivered_at', { withTimezone: true }),
    smsFailureReason: text('sms_failure_reason'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
);

export const liturgyTemplates = pgTable('liturgy_templates', {
  id: uuid('id').primaryKey().defaultRandom(),
  churchId: uuid('church_id')
    .notNull()
    .references(() => churches.id),
  name: varchar('name', { length: 180 }).notNull(),
  description: text('description'),
  recurrenceRule: varchar('recurrence_rule', { length: 40 })
    .notNull()
    .default('MANUAL'),
  priority: integer('priority').notNull().default(0),
  isDefault: boolean('is_default').notNull().default(false),
  isActive: boolean('is_active').notNull().default(true),
  createdBy: uuid('created_by')
    .notNull()
    .references(() => users.id),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const liturgyTemplateItems = pgTable('liturgy_template_items', {
  id: uuid('id').primaryKey().defaultRandom(),
  templateId: uuid('template_id')
    .notNull()
    .references(() => liturgyTemplates.id),
  position: integer('position').notNull(),
  title: varchar('title', { length: 180 }).notNull(),
  plannedOffsetMinutes: integer('planned_offset_minutes').notNull(),
  plannedDurationMinutes: integer('planned_duration_minutes').notNull(),
  ownerLabel: varchar('owner_label', { length: 120 }),
  notes: text('notes'),
  showOnProjection: boolean('show_on_projection').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const eventLiturgies = pgTable('event_liturgies', {
  id: uuid('id').primaryKey().defaultRandom(),
  eventId: uuid('event_id')
    .notNull()
    .unique()
    .references(() => events.id),
  sourceTemplateId: uuid('source_template_id').references(
    () => liturgyTemplates.id,
  ),
  preacherName: varchar('preacher_name', { length: 180 }),
  sermonTitle: varchar('sermon_title', { length: 255 }),
  preacherImageUrl: text('preacher_image_url'),
  preacherImagePublicId: varchar('preacher_image_public_id', { length: 255 }),
  projectionEnabled: boolean('projection_enabled').notNull().default(true),
  startedAt: timestamp('started_at', { withTimezone: true }),
  completedAt: timestamp('completed_at', { withTimezone: true }),
  createdBy: uuid('created_by')
    .notNull()
    .references(() => users.id),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const eventLiturgyItems = pgTable('event_liturgy_items', {
  id: uuid('id').primaryKey().defaultRandom(),
  liturgyId: uuid('liturgy_id')
    .notNull()
    .references(() => eventLiturgies.id),
  position: integer('position').notNull(),
  title: varchar('title', { length: 180 }).notNull(),
  plannedStartAt: timestamp('planned_start_at', {
    withTimezone: true,
  }).notNull(),
  plannedDurationMinutes: integer('planned_duration_minutes').notNull(),
  assignedMemberId: uuid('assigned_member_id').references(
    () => memberProfiles.id,
  ),
  ownerLabel: varchar('owner_label', { length: 120 }),
  notes: text('notes'),
  showOnProjection: boolean('show_on_projection').notNull().default(true),
  status: liturgyItemStatus('status').notNull().default('PENDING'),
  actualStartedAt: timestamp('actual_started_at', { withTimezone: true }),
  pausedAt: timestamp('paused_at', { withTimezone: true }),
  accumulatedPauseSeconds: integer('accumulated_pause_seconds')
    .notNull()
    .default(0),
  actualCompletedAt: timestamp('actual_completed_at', { withTimezone: true }),
  skippedAt: timestamp('skipped_at', { withTimezone: true }),
  timingUpdatedBy: uuid('timing_updated_by').references(() => users.id),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const refreshTokens = pgTable(
  'refresh_tokens',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    tokenHash: text('token_hash').notNull().unique(),
    deviceName: varchar('device_name', { length: 180 }),
    ipAddress: inet('ip_address'),
    userAgent: text('user_agent'),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index('refresh_tokens_user_active_idx').on(table.userId, table.revokedAt),
  ],
);

export const accountActionTokens = pgTable(
  'account_action_tokens',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    type: accountActionTokenType('type').notNull(),
    tokenHash: varchar('token_hash', { length: 64 }).notNull().unique(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    usedAt: timestamp('used_at', { withTimezone: true }),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    requestedIp: inet('requested_ip'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index('account_action_tokens_user_type_idx').on(
      table.userId,
      table.type,
      table.createdAt,
    ),
  ],
);

export const pushDevices = pgTable(
  'push_devices',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    churchId: uuid('church_id')
      .notNull()
      .references(() => churches.id),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    token: varchar('token', { length: 4096 }).notNull(),
    tokenHash: varchar('token_hash', { length: 64 }).notNull(),
    generation: uuid('generation').notNull().defaultRandom(),
    revocationHash: varchar('revocation_hash', { length: 64 }).unique(),
    approvalOnly: boolean('approval_only').notNull().default(false),
    subscribedAt: timestamp('subscribed_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    expiresAt: timestamp('expires_at', { withTimezone: true })
      .notNull()
      .default(sql`now() + interval '30 days'`),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex('push_devices_token_hash_idx').on(table.tokenHash),
    index('push_devices_recipient_idx').on(table.churchId, table.userId),
  ],
);

export const pushDeliveries = pgTable(
  'push_deliveries',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    notificationId: uuid('notification_id')
      .notNull()
      .references(() => notifications.id),
    deviceId: uuid('device_id')
      .notNull()
      .references(() => pushDevices.id),
    deviceGeneration: uuid('device_generation').notNull(),
    status: varchar('status', { length: 20 }).notNull().default('QUEUED'),
    attempts: integer('attempts').notNull().default(0),
    nextAttemptAt: timestamp('next_attempt_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    leaseId: uuid('lease_id'),
    leaseUntil: timestamp('lease_until', { withTimezone: true }),
    errorCode: varchar('error_code', { length: 100 }),
    sentAt: timestamp('sent_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex('push_deliveries_notification_device_idx').on(
      table.notificationId,
      table.deviceId,
    ),
    index('push_deliveries_due_idx').on(table.status, table.nextAttemptAt),
    check(
      'push_deliveries_status_check',
      sql`${table.status} in ('QUEUED', 'SENT', 'FAILED', 'SKIPPED')`,
    ),
  ],
);

export const eventReminderRuns = pgTable(
  'event_reminder_runs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    eventId: uuid('event_id')
      .notNull()
      .references(() => events.id),
    startsAt: timestamp('starts_at', { withTimezone: true }).notNull(),
    hoursBefore: integer('hours_before').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex('event_reminder_runs_unique').on(
      table.eventId,
      table.startsAt,
      table.hoursBefore,
    ),
  ],
);

/** Church announcements and events that do not track attendance. */
export const announcements = pgTable(
  'announcements',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    churchId: uuid('church_id')
      .notNull()
      .references(() => churches.id),
    kind: announcementKind('kind').notNull(),
    title: varchar('title', { length: 180 }).notNull(),
    theme: varchar('theme', { length: 180 }),
    description: varchar('description', { length: 2000 }),
    locationName: varchar('location_name', { length: 200 }),
    startsAt: timestamp('starts_at', { withTimezone: true }),
    endsAt: timestamp('ends_at', { withTimezone: true }),
    flyerUrl: text('flyer_url'),
    flyerPublicId: varchar('flyer_public_id', { length: 255 }),
    createdBy: uuid('created_by')
      .notNull()
      .references(() => users.id),
    updatedBy: uuid('updated_by')
      .notNull()
      .references(() => users.id),
    archivedAt: timestamp('archived_at', { withTimezone: true }),
    archivedBy: uuid('archived_by').references(() => users.id),
    pinnedAt: timestamp('pinned_at', { withTimezone: true }),
    pinnedBy: uuid('pinned_by').references(() => users.id),
    commentsClosedAt: timestamp('comments_closed_at', { withTimezone: true }),
    commentsClosedBy: uuid('comments_closed_by').references(() => users.id),
    onlineUrl: varchar('online_url', { length: 500 }),
    timeZone: varchar('time_zone', { length: 60 })
      .notNull()
      .default('Africa/Accra'),
    cancelledAt: timestamp('cancelled_at', { withTimezone: true }),
    cancelledBy: uuid('cancelled_by').references(() => users.id),
    cancellationReason: varchar('cancellation_reason', { length: 300 }),
    revision: integer('revision').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index('announcements_feed_idx')
      .on(table.churchId, table.kind, table.pinnedAt, table.createdAt)
      .where(sql`${table.archivedAt} is null`),
    check(
      'announcements_pin_consistent',
      sql`(${table.pinnedAt} is null) = (${table.pinnedBy} is null)`,
    ),
    check(
      'announcements_cancel_consistent',
      sql`(${table.cancelledAt} is null and ${table.cancelledBy} is null and ${table.cancellationReason} is null) or (${table.cancelledAt} is not null and ${table.cancelledBy} is not null)`,
    ),
    check(
      'announcements_only_events_cancel',
      sql`${table.cancelledAt} is null or ${table.kind} = 'EVENT'`,
    ),
    check(
      'announcements_online_url_https',
      sql`${table.onlineUrl} is null or ${table.onlineUrl} like 'https://%'`,
    ),
    check('announcements_revision_not_negative', sql`${table.revision} >= 0`),
    check(
      'announcements_comments_closed_consistent',
      sql`(${table.commentsClosedAt} is null) = (${table.commentsClosedBy} is null)`,
    ),
    index('announcements_church_starts_idx')
      .on(table.churchId, table.startsAt)
      .where(sql`${table.archivedAt} is null`),
    index('announcements_church_created_idx')
      .on(table.churchId, table.createdAt)
      .where(sql`${table.archivedAt} is null`),
    check(
      'announcements_title_not_blank',
      sql`char_length(btrim(${table.title})) > 0`,
    ),
    check(
      'announcements_event_has_date',
      sql`${table.kind} <> 'EVENT' or ${table.startsAt} is not null`,
    ),
    check(
      'announcements_ends_after_start',
      sql`${table.endsAt} is null or (${table.startsAt} is not null and ${table.endsAt} >= ${table.startsAt})`,
    ),
    check(
      'announcements_flyer_complete',
      sql`(${table.flyerUrl} is null) = (${table.flyerPublicId} is null)`,
    ),
    check(
      'announcements_archive_consistent',
      sql`(${table.archivedAt} is null) = (${table.archivedBy} is null)`,
    ),
  ],
);

/** One active reaction per member per post. */
export const announcementReactions = pgTable(
  'announcement_reactions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    churchId: uuid('church_id')
      .notNull()
      .references(() => churches.id),
    announcementId: uuid('announcement_id')
      .notNull()
      .references(() => announcements.id),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    reaction: feedReaction('reaction').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    unique('announcement_reactions_one_per_member').on(
      table.announcementId,
      table.userId,
    ),
    index('announcement_reactions_post_idx').on(
      table.announcementId,
      table.reaction,
    ),
  ],
);

/** Flat comments on feed posts. Authors soft-delete; moderators hide. */
export const announcementComments = pgTable(
  'announcement_comments',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    churchId: uuid('church_id')
      .notNull()
      .references(() => churches.id),
    announcementId: uuid('announcement_id')
      .notNull()
      .references(() => announcements.id),
    authorUserId: uuid('author_user_id')
      .notNull()
      .references(() => users.id),
    body: varchar('body', { length: 1000 }).notNull(),
    editedAt: timestamp('edited_at', { withTimezone: true }),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    deletedBy: uuid('deleted_by').references(() => users.id),
    hiddenAt: timestamp('hidden_at', { withTimezone: true }),
    hiddenBy: uuid('hidden_by').references(() => users.id),
    hiddenReason: varchar('hidden_reason', { length: 300 }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index('announcement_comments_thread_idx')
      .on(table.announcementId, table.createdAt)
      .where(sql`${table.deletedAt} is null and ${table.hiddenAt} is null`),
    check(
      'announcement_comments_body_not_blank',
      sql`char_length(btrim(${table.body})) > 0`,
    ),
    check(
      'announcement_comments_deleted_consistent',
      sql`(${table.deletedAt} is null) = (${table.deletedBy} is null)`,
    ),
    check(
      'announcement_comments_hidden_consistent',
      sql`(${table.hiddenAt} is null and ${table.hiddenBy} is null and ${table.hiddenReason} is null) or (${table.hiddenAt} is not null and ${table.hiddenBy} is not null and ${table.hiddenReason} is not null)`,
    ),
  ],
);

export const announcementCommentReports = pgTable(
  'announcement_comment_reports',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    churchId: uuid('church_id')
      .notNull()
      .references(() => churches.id),
    commentId: uuid('comment_id')
      .notNull()
      .references(() => announcementComments.id),
    reporterUserId: uuid('reporter_user_id')
      .notNull()
      .references(() => users.id),
    reason: varchar('reason', { length: 300 }).notNull(),
    status: commentReportStatus('status').notNull().default('OPEN'),
    resolvedBy: uuid('resolved_by').references(() => users.id),
    resolvedAt: timestamp('resolved_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    unique('announcement_comment_reports_once_per_member').on(
      table.commentId,
      table.reporterUserId,
    ),
    index('announcement_comment_reports_queue_idx').on(
      table.churchId,
      table.status,
      table.createdAt,
    ),
    check(
      'announcement_comment_reports_reason_not_blank',
      sql`char_length(btrim(${table.reason})) > 0`,
    ),
    check(
      'announcement_comment_reports_resolution_consistent',
      sql`(${table.status} = 'OPEN' and ${table.resolvedBy} is null and ${table.resolvedAt} is null) or (${table.status} <> 'OPEN' and ${table.resolvedBy} is not null and ${table.resolvedAt} is not null)`,
    ),
  ],
);

export const birthdayAnnouncementRuns = pgTable(
  'birthday_announcement_runs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    churchId: uuid('church_id')
      .notNull()
      .references(() => churches.id),
    celebrationDate: date('celebration_date').notNull(),
    celebrantCount: integer('celebrant_count').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex('birthday_announcement_runs_church_date_unique').on(
      table.churchId,
      table.celebrationDate,
    ),
    check(
      'birthday_announcement_runs_count_not_negative',
      sql`${table.celebrantCount} >= 0`,
    ),
  ],
);

export const birthdayWishes = pgTable(
  'birthday_wishes',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    churchId: uuid('church_id')
      .notNull()
      .references(() => churches.id),
    celebrantMemberId: uuid('celebrant_member_id')
      .notNull()
      .references(() => memberProfiles.id),
    senderUserId: uuid('sender_user_id')
      .notNull()
      .references(() => users.id),
    celebrationDate: date('celebration_date').notNull(),
    message: varchar('message', { length: 500 }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex('birthday_wishes_once_per_birthday').on(
      table.senderUserId,
      table.celebrantMemberId,
      table.celebrationDate,
    ),
    index('birthday_wishes_celebrant_date_idx').on(
      table.celebrantMemberId,
      table.celebrationDate,
    ),
    check(
      'birthday_wishes_message_not_blank',
      sql`char_length(btrim(${table.message})) > 0`,
    ),
  ],
);

export const mediaFiles = pgTable(
  'media_files',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    churchId: uuid('church_id')
      .notNull()
      .references(() => churches.id),
    uploadedBy: uuid('uploaded_by').references(() => users.id),
    purpose: varchar('purpose', { length: 40 })
      .$type<
        'PROFILE_PHOTO' | 'FEED_FLYER' | 'PUBLICITY_FLYER' | 'PREACHER_IMAGE'
      >()
      .notNull(),
    storageKey: varchar('storage_key', { length: 255 }).notNull(),
    contentType: varchar('content_type', { length: 100 }).notNull(),
    byteSize: integer('byte_size').notNull(),
    width: integer('width').notNull(),
    height: integer('height').notNull(),
    sourceUrl: text('source_url'),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex('media_files_storage_key_unique').on(table.storageKey),
    uniqueIndex('media_files_source_url_unique')
      .on(table.sourceUrl)
      .where(sql`${table.sourceUrl} is not null`),
    index('media_files_uploader_created_idx').on(
      table.uploadedBy,
      table.createdAt,
    ),
  ],
);
