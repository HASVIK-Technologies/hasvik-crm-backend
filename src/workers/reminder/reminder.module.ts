import { CronAuthGuard } from '@hasvik-technologies/shared-services/auth/cron-auth';
import { NotificationRestClient } from './notification-rest.client';
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ReminderControllerWorker } from './reminder.controller.worker';
import { ReminderServiceWorker } from './reminder.service.worker';
import { CronController } from './cron.controller';
@Module({ controllers:[CronController],
  imports: [ConfigModule],
  providers: [CronAuthGuard,
    ReminderControllerWorker,
    ReminderServiceWorker,
    NotificationRestClient,
  ],
})
export class ReminderModule {}
