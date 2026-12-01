import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NotificationRestClient, type NotificationRequest } from '@hasvik-technologies/shared-services/notification';
import { NotificationChannel } from '@hasvik-technologies/shared-services/mongo';
import { getNotificationDeliveryBlockReason } from '@hasvik-technologies/shared-services/common/notification-delivery.guard';
@Injectable()
export class CrmNotificationService {
  constructor(private readonly client: NotificationRestClient, private readonly config: ConfigService) {}
  private check(request: NotificationRequest) {
    const reason = getNotificationDeliveryBlockReason(this.config, request.channel as NotificationChannel);
    if (reason) throw new ServiceUnavailableException(reason);
  }
  sendImmediate(request: Omit<NotificationRequest, 'deliveryMode' | 'scheduledAt'>) {
    this.check(request);
    return this.client.send({ ...request, deliveryMode: 'immediate' });
  }
  sendScheduled(request: Omit<NotificationRequest, 'deliveryMode'>) {
    this.check(request);
    return this.client.send({ ...request, deliveryMode: 'scheduled' });
  }
  sendBulkScheduled(requests: Omit<NotificationRequest, 'deliveryMode'>[]) {
    requests.forEach(request => this.check(request));
    return this.client.sendBulk(requests.map(request => ({ ...request, deliveryMode: 'scheduled' })));
  }
}
