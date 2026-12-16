import { Types } from 'mongoose';
import {FollowUpType,FollowUpStatus } from '../enums'

export interface FollowUp {
  _id: Types.ObjectId;

  tenantId: Types.ObjectId;
  
  businessId: Types.ObjectId;

  assignedTo: Types.ObjectId;

  type: FollowUpType;

  scheduledAt: Date;

  reminderInMinutes?: number;

  /** Link to join a meeting follow-up. Empty or absent when there is none. */
  meetingLink?: string;

  status: FollowUpStatus;

  completedAt?: Date;

  tagIds: Types.ObjectId[];

  createdBy: Types.ObjectId;

  updatedBy?: Types.ObjectId;

  createdAt: Date;

  updatedAt: Date;
}