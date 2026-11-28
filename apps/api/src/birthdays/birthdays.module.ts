import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { BirthdayAnnouncementsService } from './birthday-announcements.service';
import { BirthdaysController } from './birthdays.controller';
import { BirthdaysRepository } from './birthdays.repository';
import { BirthdaysService } from './birthdays.service';

@Module({
  imports: [AuthModule],
  controllers: [BirthdaysController],
  providers: [
    BirthdaysRepository,
    BirthdaysService,
    BirthdayAnnouncementsService,
  ],
})
export class BirthdaysModule {}
