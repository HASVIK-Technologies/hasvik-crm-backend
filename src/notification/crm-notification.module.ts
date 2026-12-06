import { Module } from '@nestjs/common';
import { NotificationModule } from '@hasvik-technologies/shared-services/notification';
import { CrmNotificationService } from './crm-notification.service';
import { PushController } from './push.controller';
@Module({ controllers:[PushController], imports: [NotificationModule], providers: [CrmNotificationService], exports: [CrmNotificationService] })
export class CrmNotificationModule {}
