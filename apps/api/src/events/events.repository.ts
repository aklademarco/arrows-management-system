import { NotificationPublisher } from '../notifications/notification-publisher.service';
import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, desc, eq, gte, inArray, lt, sql } from 'drizzle-orm';
import { DATABASE, type Database } from '../database/database.module';
import {
  absenceRequests,
  attendanceRecords,
  auditLogs,
  departments,
  eventDepartments,
  events,
  recurringServiceTemplates,
} from '../database/schema';
import type { CreateEventDto } from './dto/create-event.dto';
import type { UpdateEventDto } from './dto/update-event.dto';
import type { ListEventsDto } from './dto/list-events.dto';
import type { UpdateGeofenceSettingsDto } from './dto/update-geofence-settings.dto';

@Injectable()
export class EventsRepository {
  constructor(
    @Inject(DATABASE) private readonly database: Database,
    private readonly publisher: NotificationPublisher,
  ) {}

  list(churchId: string, query: ListEventsDto = {}) {
    const filters = [eq(events.churchId, churchId)];
    if (query.status) filters.push(eq(events.status, query.status));
    if (query.from)
      filters.push(
        gte(events.startsAt, new Date(`${query.from}T00:00:00.000Z`)),
      );
    if (query.to) {
      const exclusiveEnd = new Date(`${query.to}T00:00:00.000Z`);
      exclusiveEnd.setUTCDate(exclusiveEnd.getUTCDate() + 1);
      filters.push(lt(events.startsAt, exclusiveEnd));
    }
    return this.database
      .select()
      .from(events)
      .where(and(...filters))
      .orderBy(desc(events.createdAt));
  }

  listRecurringDefaults(churchId: string) {
    return this.database
      .select({
        id: recurringServiceTemplates.id,
        name: recurringServiceTemplates.name,
        recurrenceRule: recurringServiceTemplates.recurrenceRule,
        startsAtLocal: recurringServiceTemplates.startsAtLocal,
        durationMinutes: recurringServiceTemplates.durationMinutes,
        attendanceOpensLocal: recurringServiceTemplates.attendanceOpensLocal,
        attendanceClosesLocal: recurringServiceTemplates.attendanceClosesLocal,
        lateAfterLocal: recurringServiceTemplates.lateAfterLocal,
        priority: recurringServiceTemplates.priority,
        isActive: recurringServiceTemplates.isActive,
        // Matches the requirements in AttendanceRepository.ensureRecurringEvents.
        readyToPublish: sql<boolean>`(
          ${recurringServiceTemplates.latitude} IS NOT NULL
          AND ${recurringServiceTemplates.longitude} IS NOT NULL
          AND ${recurringServiceTemplates.geofenceRadiusMeters} IS NOT NULL
          AND ${recurringServiceTemplates.createdBy} IS NOT NULL
        )`,
      })
      .from(recurringServiceTemplates)
      .where(
        and(
          eq(recurringServiceTemplates.churchId, churchId),
          eq(recurringServiceTemplates.isActive, true),
        ),
      )
      .orderBy(desc(recurringServiceTemplates.priority));
  }

  async getGeofenceSettings(churchId: string) {
    const [template] = await this.database
      .select({
        locationName: recurringServiceTemplates.locationName,
        latitude: recurringServiceTemplates.latitude,
        longitude: recurringServiceTemplates.longitude,
        geofenceRadiusMeters: recurringServiceTemplates.geofenceRadiusMeters,
        maximumAccuracyMeters: recurringServiceTemplates.maximumAccuracyMeters,
      })
      .from(recurringServiceTemplates)
      .where(
        and(
          eq(recurringServiceTemplates.churchId, churchId),
          eq(recurringServiceTemplates.isActive, true),
        ),
      )
      .orderBy(desc(recurringServiceTemplates.priority))
      .limit(1);

    if (
      !template ||
      template.latitude === null ||
      template.longitude === null ||
      template.geofenceRadiusMeters === null
    ) {
      return {
        configured: false,
        locationName: '',
        latitude: null,
        longitude: null,
        geofenceRadiusMeters: 100,
        maximumAccuracyMeters: template?.maximumAccuracyMeters ?? 50,
      };
    }

    return {
      configured: true,
      locationName: template.locationName ?? '',
      latitude: Number(template.latitude),
      longitude: Number(template.longitude),
      geofenceRadiusMeters: template.geofenceRadiusMeters,
      maximumAccuracyMeters: template.maximumAccuracyMeters,
    };
  }

  updateGeofenceSettings(
    dto: UpdateGeofenceSettingsDto,
    admin: { id: string; churchId: string },
  ) {
    const now = new Date();
    const setting = {
      locationName: dto.locationName.trim() || null,
      latitude: String(dto.latitude),
      longitude: String(dto.longitude),
      geofenceRadiusMeters: dto.geofenceRadiusMeters,
      maximumAccuracyMeters: dto.maximumAccuracyMeters,
      updatedAt: now,
    };

    return this.database.transaction(async (transaction) => {
      const templates = await transaction
        .update(recurringServiceTemplates)
        // Sunday services are generated only for templates with a creator.
        .set({
          ...setting,
          createdBy: sql`coalesce(${recurringServiceTemplates.createdBy}, ${admin.id}::uuid)`,
        })
        .where(
          and(
            eq(recurringServiceTemplates.churchId, admin.churchId),
            eq(recurringServiceTemplates.isActive, true),
          ),
        )
        .returning({ id: recurringServiceTemplates.id });

      if (templates.length === 0) {
        throw new NotFoundException(
          'No active recurring service template was found for this church.',
        );
      }

      const scheduledEvents = await transaction
        .update(events)
        .set(setting)
        .where(
          and(
            eq(events.churchId, admin.churchId),
            inArray(events.status, ['DRAFT', 'SCHEDULED']),
            gte(events.attendanceClosesAt, now),
            sql`(${events.locationName}, ${events.latitude}, ${events.longitude}, ${events.geofenceRadiusMeters}, ${events.maximumAccuracyMeters})
              IS DISTINCT FROM (${setting.locationName}::text, ${setting.latitude}::numeric, ${setting.longitude}::numeric, ${setting.geofenceRadiusMeters}::integer, ${setting.maximumAccuracyMeters}::integer)`,
          ),
        )
        .returning();

      for (const event of scheduledEvents) {
        if (event.status !== 'DRAFT')
          await this.publisher.event(
            transaction,
            event,
            'EVENT_UPDATED',
            undefined,
            admin.id,
          );
      }
      await transaction.insert(auditLogs).values({
        churchId: admin.churchId,
        actorUserId: admin.id,
        action: 'CHURCH_GEOFENCE_UPDATED',
        entityType: 'CHURCH',
        entityId: admin.churchId,
        newData: {
          ...dto,
          recurringTemplatesUpdated: templates.length,
          scheduledEventsUpdated: scheduledEvents.length,
        },
      });

      return {
        ...dto,
        locationName: dto.locationName.trim(),
        recurringTemplatesUpdated: templates.length,
        scheduledEventsUpdated: scheduledEvents.length,
      };
    });
  }

  create(dto: CreateEventDto, admin: { id: string; churchId: string }) {
    const requiredDepartmentIds = Array.from(
      new Set(dto.requiredDepartmentIds ?? []),
    );
    return this.database.transaction(async (transaction) => {
      if (requiredDepartmentIds.length > 0) {
        const owned = await transaction
          .select({ id: departments.id })
          .from(departments)
          .where(
            and(
              eq(departments.churchId, admin.churchId),
              eq(departments.isActive, true),
              inArray(departments.id, requiredDepartmentIds),
            ),
          );
        if (owned.length !== requiredDepartmentIds.length)
          throw new BadRequestException(
            'One or more required departments were not found in this church.',
          );
      }
      const [event] = await transaction
        .insert(events)
        .values({
          churchId: admin.churchId,
          name: dto.name.trim(),
          eventType: dto.eventType.trim().toUpperCase(),
          description: dto.description?.trim() || null,
          startsAt: new Date(dto.startsAt),
          endsAt: new Date(dto.endsAt),
          attendanceOpensAt: new Date(dto.attendanceOpensAt),
          attendanceClosesAt: new Date(dto.attendanceClosesAt),
          earlyUntil: dto.earlyUntil ? new Date(dto.earlyUntil) : null,
          lateAfter: new Date(dto.lateAfter),
          locationName: dto.locationName?.trim() || null,
          latitude: String(dto.latitude),
          longitude: String(dto.longitude),
          geofenceRadiusMeters: dto.geofenceRadiusMeters,
          maximumAccuracyMeters: dto.maximumAccuracyMeters,
          status: 'SCHEDULED',
          createdBy: admin.id,
        })
        .returning();
      if (requiredDepartmentIds.length > 0) {
        await transaction.insert(eventDepartments).values(
          requiredDepartmentIds.map((departmentId) => ({
            eventId: event.id,
            departmentId,
          })),
        );
      }
      await transaction.insert(auditLogs).values({
        churchId: admin.churchId,
        actorUserId: admin.id,
        action: 'EVENT_CREATED',
        entityType: 'EVENT',
        entityId: event.id,
        newData: {
          name: event.name,
          startsAt: event.startsAt,
          status: event.status,
          requiredDepartmentIds,
        },
      });
      await this.publisher.event(transaction, event, 'EVENT_CREATED');
      return { ...event, requiredDepartmentIds };
    });
  }

  async findById(eventId: string, churchId: string) {
    const [event] = await this.database
      .select()
      .from(events)
      .where(and(eq(events.id, eventId), eq(events.churchId, churchId)))
      .limit(1);
    if (!event) throw new NotFoundException('Event not found.');
    const assigned = await this.database
      .select({ departmentId: eventDepartments.departmentId })
      .from(eventDepartments)
      .where(eq(eventDepartments.eventId, eventId));
    return {
      ...event,
      requiredDepartmentIds: assigned.map((row) => row.departmentId),
    };
  }

  update(
    eventId: string,
    churchId: string,
    dto: UpdateEventDto,
    actorId: string,
  ) {
    return this.database.transaction(async (transaction) => {
      const [before] = await transaction
        .select()
        .from(events)
        .where(and(eq(events.id, eventId), eq(events.churchId, churchId)))
        .for('update');
      if (!before) throw new NotFoundException('Event not found.');
      if (!['DRAFT', 'SCHEDULED'].includes(before.status))
        throw new BadRequestException(
          'Only draft or scheduled events can be edited.',
        );
      const [event] = await transaction
        .update(events)
        .set({
          ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
          ...(dto.description !== undefined
            ? { description: dto.description.trim() || null }
            : {}),
          ...(dto.startsAt ? { startsAt: new Date(dto.startsAt) } : {}),
          ...(dto.endsAt ? { endsAt: new Date(dto.endsAt) } : {}),
          ...(dto.attendanceOpensAt
            ? { attendanceOpensAt: new Date(dto.attendanceOpensAt) }
            : {}),
          ...(dto.attendanceClosesAt
            ? { attendanceClosesAt: new Date(dto.attendanceClosesAt) }
            : {}),
          ...(dto.earlyUntil ? { earlyUntil: new Date(dto.earlyUntil) } : {}),
          ...(dto.lateAfter ? { lateAfter: new Date(dto.lateAfter) } : {}),
          ...(dto.locationName !== undefined
            ? { locationName: dto.locationName.trim() || null }
            : {}),
          ...(dto.geofenceRadiusMeters !== undefined
            ? { geofenceRadiusMeters: dto.geofenceRadiusMeters }
            : {}),
          ...(dto.maximumAccuracyMeters !== undefined
            ? { maximumAccuracyMeters: dto.maximumAccuracyMeters }
            : {}),
          updatedAt: new Date(),
        })
        .where(and(eq(events.id, eventId), eq(events.churchId, churchId)))
        .returning();
      if (!event) throw new NotFoundException('Event not found.');
      await transaction.insert(auditLogs).values({
        churchId,
        actorUserId: actorId,
        action: 'EVENT_UPDATED',
        entityType: 'EVENT',
        entityId: eventId,
        newData: dto,
      });
      const changed = Object.keys(dto).some((key) => {
        const field = key as keyof typeof event;
        const previous = before[field];
        const current = event[field];
        return (
          (previous instanceof Date ? previous.getTime() : previous) !==
          (current instanceof Date ? current.getTime() : current)
        );
      });
      if (changed && event.status !== 'DRAFT')
        await this.publisher.event(
          transaction,
          event,
          'EVENT_UPDATED',
          undefined,
          actorId,
        );
      return event;
    });
  }

  cancel(eventId: string, churchId: string, actorId: string, reason: string) {
    return this.database.transaction(async (transaction) => {
      const [current] = await transaction
        .select()
        .from(events)
        .where(and(eq(events.id, eventId), eq(events.churchId, churchId)))
        .limit(1)
        .for('update');
      if (!current) throw new NotFoundException('Event not found.');
      if (current.status === 'CANCELLED') {
        const preserved = await transaction
          .select({ id: attendanceRecords.id })
          .from(attendanceRecords)
          .where(eq(attendanceRecords.eventId, eventId));
        return {
          event: current,
          preservedAttendanceRecords: preserved.length,
          alreadyCancelled: true,
        };
      }
      const now = new Date();
      const [event] = await transaction
        .update(events)
        .set({
          status: 'CANCELLED',
          cancelledAt: now,
          cancelledBy: actorId,
          cancellationReason: reason,
          updatedAt: now,
        })
        .where(eq(events.id, eventId))
        .returning();
      const affected = await transaction
        .update(attendanceRecords)
        .set({ pointsAwarded: 0, updatedAt: now })
        .where(eq(attendanceRecords.eventId, eventId))
        .returning({ id: attendanceRecords.id });
      // Event-specific absence requests for this event are moot once it is
      // cancelled; move any still-open ones to CANCELLED. Date-range requests
      // span other events and are left untouched.
      const cancelledRequests = await transaction
        .update(absenceRequests)
        .set({
          status: 'CANCELLED',
          reviewNote: 'Event cancelled.',
          reviewedBy: actorId,
          reviewedAt: now,
          updatedAt: now,
        })
        .where(
          and(
            eq(absenceRequests.eventId, eventId),
            inArray(absenceRequests.status, [
              'PENDING',
              'APPROVED',
              'NEEDS_CLARIFICATION',
            ]),
          ),
        )
        .returning({ id: absenceRequests.id });
      await transaction.insert(auditLogs).values({
        churchId,
        actorUserId: actorId,
        action: 'EVENT_CANCELLED',
        entityType: 'EVENT',
        entityId: eventId,
        previousData: { status: current.status },
        newData: { status: 'CANCELLED' },
        metadata: {
          reason,
          preservedAttendanceRecords: affected.length,
          cancelledAbsenceRequests: cancelledRequests.length,
        },
      });
      await this.publisher.event(
        transaction,
        event,
        'EVENT_CANCELLED',
        undefined,
        actorId,
      );
      return {
        event,
        preservedAttendanceRecords: affected.length,
        cancelledAbsenceRequests: cancelledRequests.length,
        alreadyCancelled: false,
      };
    });
  }
}
