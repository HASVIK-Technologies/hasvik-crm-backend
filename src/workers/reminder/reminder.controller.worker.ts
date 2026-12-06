import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron, CronExpression } from '@nestjs/schedule';
import { ReminderServiceWorker } from './reminder.service.worker';

@Injectable()
export class ReminderControllerWorker {
  private readonly logger = new Logger(ReminderControllerWorker.name);

  constructor(private readonly reminderService: ReminderServiceWorker, private readonly config:ConfigService) {}

  @Cron(CronExpression.EVERY_5_MINUTES)
  async checkReminders(): Promise<void> {
    if(this.config.get('REMINDER_WORKER_MODE',process.env.VERCEL?'HTTP':'CRON')!=='CRON')return;
    this.logger.log('Checking reminders...');
    await this.reminderService.checkReminders();
  }
}
