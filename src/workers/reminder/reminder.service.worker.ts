import { randomUUID } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import moment from 'moment-timezone';
import mongoose, { Model, Types } from 'mongoose';
import { Business, ContactNumber, FollowUp } from '../../mongo/interfaces';
import { FollowUpStatus } from '../../mongo/enums';
import { MongoService } from '@hasvik-technologies/shared-services/mongo';
import type { MongoModels } from '../../mongo/mongo.models';
import { ReminderOutboxSchema } from './reminder-outbox.schema';
import {
  NotificationRestClient,
  NotificationRequest,
  ReminderRequest,
} from './notification-rest.client';

const DEFAULT_REMINDER_TEMPLATE_CODE = 'BUSINESS_FOLLOWUP_WITH_IMAGE';
const DEFAULT_REMINDER_HEADER_IMAGE_URL =
  'https://hasvik.s3.ap-south-1.amazonaws.com/crm/logo/hasvik-reminder.jpeg';
const DEFAULT_REMINDER_BUSINESS_NAME = 'HASVIK Tech';
type ReminderBusiness = Pick<
  Business,
  '_id' | 'name' | 'phoneNumbers' | 'whatsappNumbers'
>;
type FollowUpWithBusiness = Omit<FollowUp, 'businessId' | 'assignedTo'> & {
  businessId: ReminderBusiness | null;
  assignedTo: { _id: Types.ObjectId; fullName: string; phoneNumber?: string } | null;
};
interface OutboxRecord {
  _id: Types.ObjectId;
  tenantId: Types.ObjectId;
  followUpId: Types.ObjectId;
  idempotencyKey: string;
  payload: NotificationRequest;
  status: string;
  attempts: number;
  nextAttemptAt: Date;
  lastError?: string;
  acceptedId?: string;
}

@Injectable()
export class ReminderServiceWorker {
  private readonly logger = new Logger(ReminderServiceWorker.name);
  private isRunning = false;
  constructor(
    private readonly mongo: MongoService<MongoModels>,
    private readonly client: NotificationRestClient,
    private readonly configService: ConfigService,
  ) {}
  private outbox(): Model<OutboxRecord> {
    return mongoose.connection.model<OutboxRecord>(
      'ReminderOutbox',
      ReminderOutboxSchema,
    );
  }

  async checkReminders(): Promise<void> {
    if(this.configService.get('REMINDER_WORKER_ENABLED','true')==='false') return;
    if (this.isRunning) {
      this.logger.warn('Previous reminder run still active');
      return;
    }
    this.isRunning = true;
    const owner=randomUUID();
    const locks=mongoose.connection.collection('worker_locks');
    let acquired=false;
    try {
      try {const result=await locks.updateOne({_id:'crm-reminders' as any,$or:[{until:{$lte:new Date()}},{until:{$exists:false}}]},{$set:{owner,until:new Date(Date.now()+300000)}},{upsert:true});acquired=!!(result.modifiedCount||result.upsertedCount);}catch(e){if((e as {code?:number}).code!==11000)throw e;}
      if(!acquired)return;
      await this.collectDueReminders();
      await this.collectOverduePush();
      await this.flushOutbox();
    } finally {
      try {if(acquired)await locks.deleteOne({_id:'crm-reminders' as any,owner});}finally{this.isRunning = false;}
    }
  }

  private async collectDueReminders(): Promise<void> {
    const now = new Date();
    const lookbackDays = Math.max(
      1,
      Number(this.configService.get('REMINDER_LOOKBACK_DAYS') || 30),
    );
    const earliest = new Date(now.getTime() - lookbackDays * 86400000);

    const reminderTime = {
      $subtract: ['$scheduledAt', { $multiply: ['$reminderInMinutes', 60000] }],
    };

    const followUps = (await this.mongo.models.followUp
      .find({
        status: FollowUpStatus.SCHEDULED,
        reminderInMinutes: { $gte: 0 },
        $expr: {
          $and: [
            { $lte: [reminderTime, now] },
            { $gte: [reminderTime, earliest] },
          ],
        },
      })
      .populate<{ businessId: ReminderBusiness | null }>(
        'businessId',
        '_id name phoneNumbers whatsappNumbers',
      )
      .populate<{
        assignedTo: { _id: Types.ObjectId; fullName: string; phoneNumber?: string } | null;
      }>('assignedTo', 'fullName phoneNumber')
      .exec()) as FollowUpWithBusiness[];

    for (const followUp of followUps) {
      const payloads:NotificationRequest[]=[];
      const whatsapp=this.buildPayload(followUp);if(whatsapp)payloads.push(whatsapp);
      if(this.configService.get('CB_PUSH')==='false' && followUp.assignedTo?._id && followUp.businessId && await this.mongo.models.user.exists({_id:followUp.assignedTo._id,tenantId:followUp.tenantId,isActive:true})){payloads.push({tenantId:String(followUp.tenantId),recipient:String(followUp.assignedTo._id),channel:'push',deliveryMode:'immediate',category:'reminder',templateCode:'FOLLOWUP_REMINDER',variables:{title:'Follow-up reminder',body:`Your scheduled follow-up is due.`,businessName:(await this.mongo.models.business.findOne({_id:followUp.businessId._id,tenantId:followUp.tenantId}).select('name').lean())?.name ?? '',actionUrl:`/follow-ups/${followUp._id}`},idempotencyKey:`follow-up-push:${followUp._id}:${followUp.scheduledAt.getTime()}:${followUp.assignedTo._id}`});}
      for(const payload of payloads){
      await this.outbox().updateOne(
        { idempotencyKey: payload.idempotencyKey },
        {
          $setOnInsert: {
            tenantId: this.mongo.toObjectId(payload.tenantId),
            followUpId: followUp._id,
            payload,
            status: 'pending',
            attempts: 0,
            nextAttemptAt: new Date(),
          },
        },
        { upsert: true },
      );
      }
    }
  }

  private async collectOverduePush():Promise<void>{
    if(this.configService.get('CB_PUSH')!=='false')return;
    const now=new Date();const earliest=new Date(now.getTime()-86400000*Math.max(1,Number(this.configService.get('REMINDER_LOOKBACK_DAYS')||30)));
    const cursor=this.mongo.models.followUp.find({status:{$in:[FollowUpStatus.SCHEDULED,FollowUpStatus.OVERDUE]},scheduledAt:{$lt:now,$gte:earliest}}).select('_id tenantId assignedTo scheduledAt businessId').lean().cursor();
    for await(const followUp of cursor){if(!await this.mongo.models.user.exists({_id:followUp.assignedTo,tenantId:followUp.tenantId,isActive:true}))continue;const payload:NotificationRequest={tenantId:String(followUp.tenantId),recipient:String(followUp.assignedTo),channel:'push',deliveryMode:'immediate',category:'reminder',templateCode:'FOLLOWUP_OVERDUE',variables:{title:'Follow-up overdue',body:'A scheduled follow-up is overdue.',businessName:(await this.mongo.models.business.findOne({_id:followUp.businessId,tenantId:followUp.tenantId}).select('name').lean())?.name ?? '',actionUrl:`/follow-ups/${followUp._id}`},idempotencyKey:`follow-up-overdue:${followUp._id}:${followUp.scheduledAt.getTime()}:${followUp.assignedTo}`};await this.outbox().updateOne({idempotencyKey:payload.idempotencyKey},{$setOnInsert:{tenantId:followUp.tenantId,followUpId:followUp._id,payload,status:'pending',attempts:0,nextAttemptAt:now}},{upsert:true});}
  }

  private buildPayload(followUp: FollowUpWithBusiness): ReminderRequest | null {
    const followUpId = followUp._id.toString();
    const business = followUp.businessId;
    const assignedTo = followUp.assignedTo;
    if (!business || !assignedTo?.phoneNumber) {
      this.logger.warn(
        `Reminder ${followUpId} missing business or recipient; needs correction`,
      );
      return null;
    }
    const businessContacts: ContactNumber[] = [
      ...(business.whatsappNumbers ?? []),
      ...(business.phoneNumbers ?? []),
    ];
    const primaryContact =
      businessContacts.find((c) => c.isPrimary) ?? businessContacts[0];
    return {
      tenantId: followUp.tenantId.toString(),
      channel: 'whatsapp',
      category: 'reminder',
      recipient: assignedTo.phoneNumber,
      templateCode:
        this.configService.get<string>('REMINDER_WHATSAPP_TEMPLATE_CODE') ||
        DEFAULT_REMINDER_TEMPLATE_CODE,
      variables: {
        headerImageUrl:
          this.configService.get<string>(
            'REMINDER_WHATSAPP_HEADER_IMAGE_URL',
          ) || DEFAULT_REMINDER_HEADER_IMAGE_URL,
        customerName: assignedTo.fullName || 'Admin',
        businessName:
          this.configService.get<string>('REMINDER_WHATSAPP_BUSINESS_NAME') ||
          DEFAULT_REMINDER_BUSINESS_NAME,
        businessDisplayName: business.name,
        contactPerson: primaryContact?.name || business.name,
        phoneNumber: primaryContact?.number || assignedTo.phoneNumber,
        followUpDate: moment.utc(followUp.scheduledAt).format('DD MMM YYYY'),
        followUpTime: moment.utc(followUp.scheduledAt).format('hh:mm A'),
        purpose: 'Followup Reminder',
        assignedTo: assignedTo.fullName || 'Your team',
      },
      idempotencyKey: `follow-up-reminder:${followUpId}:${followUp.scheduledAt.getTime()}`,
    };
  }

  private async flushOutbox(): Promise<void> {
    const batchSize = Math.min(
      100,
      Math.max(1, Number(this.configService.get('REMINDER_BATCH_SIZE') || 50)),
    );
    // Pending records survive process restarts and are never deleted on transport failure.
    const deadline=Date.now()+15000;
    for (let page = 0; page < 100 && Date.now()<deadline; page++) {
      const pending = await this.outbox()
        .find({ status: 'pending', nextAttemptAt: { $lte: new Date() }, ...(this.configService.get('CB_PUSH')==='false'?{}:{'payload.channel':{$ne:'push'}}) })
        .sort({ createdAt: 1 })
        .limit(batchSize)
        .lean();
      if (!pending.length) break;
      try {
        // The notification service rejects immediate requests on its bulk endpoint.
        const results: import('./notification-rest.client').ReminderResponse[] = [];
        const scheduled = pending.map((record, index) => ({ record, index }))
          .filter(({ record }) => record.payload.deliveryMode !== 'immediate');
        if (scheduled.length) {
          const bulk = await this.client.sendBulk(scheduled.map(({ record }) => record.payload));
          results.push(...bulk.map(result => ({ ...result, index: scheduled[result.index].index })));
        }
        for (const [index, record] of pending.entries()) {
          if (record.payload.deliveryMode !== 'immediate') continue;
          if (Date.now() >= deadline) break;
          try {
            const response = await this.client.send(record.payload);
            results.push({ index, ok: true, ...response });
          } catch (error) {
            results.push({ index, ok: false, error: error instanceof Error ? error.message : String(error) });
          }
        }
        for (const result of results) {
          const record = pending[result.index];
          if (!record) {
            continue;
          }

          if (result.ok) {
            await this.outbox().updateOne(
              { _id: record._id },
              {
                $set: {
                  status: 'accepted',
                  acceptedId: result.id,
                  lastError: null,
                },
              },
            );
          } else {
            await this.scheduleRetry(
              record,
              result.error || 'Rejected by notification service',
            );
          }
        }
      } catch (e) {
        for (const record of pending)
          await this.scheduleRetry(
            record,
            e instanceof Error ? e.message : String(e),
          );
        break;
      }
    }
  }

  private async scheduleRetry(record: OutboxRecord, error: string) {
    const attempts = record.attempts + 1;
    const delay = Math.min(
      3600000,
      30000 * Math.pow(2, Math.min(attempts - 1, 7)),
    );
    await this.outbox().updateOne(
      { _id: record._id, status:'pending' },
      {
        $set: {
          status: 'pending',
          attempts,
          nextAttemptAt: new Date(Date.now() + delay),
          lastError: error,
        },
      },
    );
    this.logger.warn(
      `Reminder ${record.idempotencyKey} pending retry: ${error}`,
    );
  }
}
