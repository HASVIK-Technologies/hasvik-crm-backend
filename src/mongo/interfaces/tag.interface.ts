
import { Types } from 'mongoose';
import { EntityType } from '@hasvik-technologies/shared-services/mongo';

export interface Tag {
  _id: Types.ObjectId;
  tenantId: Types.ObjectId;

  name: string;
  key: string;
  color?: string;
  description?: string;
  entityType: EntityType

  createdBy: Types.ObjectId;
  updatedBy?: Types.ObjectId;

  createdAt: Date;
  updatedAt: Date;
}
