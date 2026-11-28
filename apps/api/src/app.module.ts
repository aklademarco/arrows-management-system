import { NotificationPublishingModule } from './notifications/notification-publishing.module';
import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { ConfigModule } from '@nestjs/config';
import { AuthModule } from './auth/auth.module';
import { DatabaseModule } from './database/database.module';
import { HealthModule } from './health/health.module';
import { AdminModule } from './admin/admin.module';
import { MembersModule } from './members/members.module';
import { DepartmentsModule } from './departments/departments.module';
import { AttendanceModule } from './attendance/attendance.module';
import { EventsModule } from './events/events.module';
import { AbsenceRequestsModule } from './absence-requests/absence-requests.module';
import { LeaderboardsModule } from './leaderboards/leaderboards.module';
import { ReportsModule } from './reports/reports.module';
import { AuditLogsModule } from './audit-logs/audit-logs.module';
import { NotificationsModule } from './notifications/notifications.module';
import { PastoralCareModule } from './pastoral-care/pastoral-care.module';
import { MinistryContentModule } from './ministry-content/ministry-content.module';
import { LeadershipMessagesModule } from './leadership-messages/leadership-messages.module';
import { LiturgiesModule } from './liturgies/liturgies.module';
import { AnnouncementsModule } from './announcements/announcements.module';
import { BirthdaysModule } from './birthdays/birthdays.module';
import { MediaModule } from './media/media.module';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerModule } from '@nestjs/throttler';
import { AppThrottlerGuard } from './common/security/app-throttler.guard';
import { RATE_LIMITS } from './common/security/rate-limits';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['../../.env', '.env'],
    }),
    ThrottlerModule.forRoot({
      throttlers: [RATE_LIMITS.general],
      errorMessage: 'Too many requests. Please try again later.',
    }),
    DatabaseModule,
    NotificationPublishingModule,
    HealthModule,
    AuthModule,
    AdminModule,
    MembersModule,
    DepartmentsModule,
    AttendanceModule,
    EventsModule,
    AbsenceRequestsModule,
    LeaderboardsModule,
    ReportsModule,
    AuditLogsModule,
    NotificationsModule,
    PastoralCareModule,
    MinistryContentModule,
    LeadershipMessagesModule,
    LiturgiesModule,
    AnnouncementsModule,
    BirthdaysModule,
    MediaModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    {
      provide: APP_GUARD,
      useClass: AppThrottlerGuard,
    },
  ],
})
export class AppModule {}
