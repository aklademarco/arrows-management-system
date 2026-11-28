import {
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { BirthdaysRepository } from './birthdays.repository';

/** Checks every minute whether a church's daily birthday notice is due. */
@Injectable()
export class BirthdayAnnouncementsService
  implements OnModuleInit, OnModuleDestroy
{
  private timer?: NodeJS.Timeout;
  private processing = false;
  private readonly logger = new Logger(BirthdayAnnouncementsService.name);
  constructor(private readonly repository: BirthdaysRepository) {}
  onModuleInit() {
    this.timer = setInterval(() => void this.process(), 60_000);
    this.timer.unref();
    void this.process();
  }
  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }
  async process() {
    if (this.processing) return;
    this.processing = true;
    try {
      await this.repository.announceDue();
    } catch {
      this.logger.error('Birthday announcement cycle failed; it will retry.');
    } finally {
      this.processing = false;
    }
  }
}
