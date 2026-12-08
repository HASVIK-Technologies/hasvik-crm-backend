import { CrmNotificationService } from '../notification/crm-notification.service';
import { Optional } from '@nestjs/common';
import {
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Types } from 'mongoose';

import { MongoService } from '@hasvik-technologies/shared-services/mongo';
import type { MongoModels } from '../mongo/mongo.models';
import { CreateNoteDto } from './dto/create-note.dto';
import { UpdateNoteDto } from './dto/update-note.dto';
import { Note } from '../mongo/interfaces';
import { NoteEntityType } from '../mongo/enums';
import { EntityType } from '@hasvik-technologies/shared-services/mongo';
import { NoteFilterDto } from './dto/note-filter.dto';
import { GetBusinessFollowUpNotesQueryDto } from './dto/get-business-followup-notes.dto';

@Injectable()
export class NoteService {
  private readonly logger = new Logger(NoteService.name);

  constructor(
    private readonly mongo: MongoService<MongoModels>,
    @Optional() private readonly notifications?: CrmNotificationService,
  ) {}

  /**
   * Create a new note
   */
  async create(
    tenantId: string,
    dto: CreateNoteDto,
    userId: string,
  ): Promise<Note> {
    this.logger.log(
      `Creating note. Entity Type: ${dto.entityType}, Entity ID: ${dto.entityId}, User ID: ${userId}, Tenant ID: ${tenantId}`,
    );

    if (!Types.ObjectId.isValid(dto.entityId)) {
      this.logger.warn(
        `Invalid entity ID while creating note: ${dto.entityId}`,
      );

      throw new NotFoundException(
        'Invalid entity id.',
      );
    }

    if (!Types.ObjectId.isValid(userId)) {
      this.logger.warn(
        `Invalid user ID while creating note: ${userId}`,
      );

      throw new NotFoundException(
        'Invalid user id.',
      );
    }

    // Validate that the referenced entity exists
    await this.validateEntity(
      tenantId,
      dto.entityType,
      dto.entityId,
    );

    const createdNote = new this.mongo.models.note({
      tenantId: this.mongo.toObjectId(tenantId),
      entityType: dto.entityType,
      entityId: new Types.ObjectId(dto.entityId),
      content: dto.content,
      createdBy: new Types.ObjectId(userId),
    });

    const savedNote = await createdNote.save();

    this.logger.log(
      `Note created successfully. Note ID: ${savedNote._id}`,
    );

    await this.notifyConversation(tenantId, savedNote, false);
    return savedNote;
  }

  /**
   * Validate referenced entity
   */
  private async validateEntity(
    tenantId: string,
    entityType: NoteEntityType,
    entityId: string,
  ): Promise<void> {
    this.logger.log(
      `Validating note entity. Entity Type: ${entityType}, Entity ID: ${entityId}, Tenant ID: ${tenantId}`,
    );

    const objectId = new Types.ObjectId(entityId);

    let entity: any;

    switch (entityType) {
      case NoteEntityType.BUSINESS:
        entity = await this.mongo.models.business.exists({
          _id: objectId,
          tenantId: this.mongo.toObjectId(tenantId),
        });
        break;

      case NoteEntityType.FOLLOW_UP:
        entity = await this.mongo.models.followUp.exists({
          _id: objectId,
          tenantId: this.mongo.toObjectId(tenantId),
        });
        break;

      default:
        this.logger.warn(
          `Invalid note entity type: ${entityType}`,
        );

        throw new NotFoundException(
          'Invalid note entity type.',
        );
    }

    if (!entity) {
      this.logger.warn(
        `Referenced entity not found. Entity Type: ${entityType}, Entity ID: ${entityId}, Tenant ID: ${tenantId}`,
      );

      throw new NotFoundException(
        `${entityType} not found.`,
      );
    }

    this.logger.log(
      `Note entity validated successfully. Entity Type: ${entityType}, Entity ID: ${entityId}, Tenant ID: ${tenantId}`,
    );
  }

  /**
   * Get note by ID
   */
  async findById(tenantId: string, id: string): Promise<Note> {
    this.logger.log(
      `Fetching note by ID: ${id}, Tenant ID: ${tenantId}`,
    );

    if (!Types.ObjectId.isValid(id)) {
      this.logger.warn(
        `Invalid note ID: ${id}, Tenant ID: ${tenantId}`,
      );

      throw new NotFoundException(
        'Invalid note id.',
      );
    }

    const note = await this.mongo.models.note
      .findOne({ _id: id, tenantId: this.mongo.toObjectId(tenantId) })
      .populate('createdBy', 'name email')
      .populate('updatedBy', 'name email')
      .lean()
      .exec();

    if (!note) {
      this.logger.warn(
        `Note not found. Note ID: ${id}, Tenant ID: ${tenantId}`,
      );

      throw new NotFoundException(
        'Note not found.',
      );
    }

    this.logger.log(
      `Note fetched successfully. Note ID: ${id}, Tenant ID: ${tenantId}`,
    );

    return note;
  }

  /**
   * Get notes by entity
   */
  async findAll(
    tenantId: string,
    query: NoteFilterDto,
  ): Promise<Note[]> {
    const filter: Record<string, any> = {
      tenantId: this.mongo.toObjectId(tenantId),
    };

    const entityType = query.entityType;
    const entityId = query.entityId;

    this.logger.log(
      `Fetching notes. Entity Type: ${entityType || 'all'}, Entity ID: ${entityId || 'all'}, Tenant ID: ${tenantId}`,
    );

    if (entityType) {
      filter.entityType = entityType;
    }

    if (entityId) {
      if (!Types.ObjectId.isValid(entityId)) {
        this.logger.warn(
          `Invalid entity ID while fetching notes: ${entityId}, Tenant ID: ${tenantId}`,
        );

        throw new NotFoundException(
          'Invalid entity id.',
        );
      }

      filter.entityId = this.mongo.toObjectId(entityId);
    }

    const notes = await this.mongo.models.note
      .find(filter)
      .populate('createdBy', 'name email')
      .populate('updatedBy', 'name email')
      .sort({ createdAt: -1, _id: -1 })
      .lean()
      .exec();

    this.logger.log(
      `Notes fetched successfully. Count: ${notes.length}`,
    );

    return notes;
  }

  /**
   * Update note
   */
  async update(
    tenantId: string,
    id: string,
    dto: UpdateNoteDto,
    userId: string,
  ): Promise<Note> {
    this.logger.log(
      `Updating note. Note ID: ${id}, User ID: ${userId}, Tenant ID: ${tenantId}`,
    );

    if (!Types.ObjectId.isValid(id)) {
      this.logger.warn(
        `Invalid note ID while updating: ${id}, Tenant ID: ${tenantId}`,
      );

      throw new NotFoundException(
        'Invalid note id.',
      );
    }

    if (!Types.ObjectId.isValid(userId)) {
      this.logger.warn(
        `Invalid user ID while updating note: ${userId}, Tenant ID: ${tenantId}`,
      );

      throw new NotFoundException(
        'Invalid user id.',
      );
    }

    const previous = await this.mongo.models.note.findOne({ _id: id, tenantId }).lean().exec();
    const note = await this.mongo.models.note
      .findOneAndUpdate(
        { _id: id, tenantId: this.mongo.toObjectId(tenantId) },
        {
          content: dto.content,
          updatedBy: new Types.ObjectId(userId),
        },
        {
          new: true,
          runValidators: true,
        },
      )
      .populate('createdBy', 'name email')
      .populate('updatedBy', 'name email')
      .lean()
      .exec();

    if (!note) {
      this.logger.warn(
        `Note not found while updating. Note ID: ${id}`,
      );

      throw new NotFoundException(
        'Note not found.',
      );
    }

    this.logger.log(
      `Note updated successfully. Note ID: ${id}, Tenant ID: ${tenantId}`,
    );

    if (previous && previous.content !== note.content) {
      await this.notifyConversation(tenantId, note, true);
    }
    return note;
  }

  private async notifyConversation(tenantId: string, note: Note, updated: boolean): Promise<void> {
    if (process.env.CB_PUSH !== 'false' || !this.notifications) return;
    try {
      const isFollowUp = note.entityType === NoteEntityType.FOLLOW_UP;
      const entity = isFollowUp
        ? await this.mongo.models.followUp.findOne({ _id: note.entityId, tenantId }).lean()
        : await this.mongo.models.business.findOne({ _id: note.entityId, tenantId }).lean();
      if (!entity?.assignedTo) return;
      const target = await this.mongo.models.user.findOne({ _id: entity.assignedTo, tenantId, isActive: true }).select('_id').lean();
      if (!target) return;
      const followUp = isFollowUp ? await this.mongo.models.followUp.findOne({ _id: note.entityId, tenantId }).select('businessId').lean() : null;
      const lead = await this.mongo.models.business.findOne({ _id: isFollowUp ? followUp?.businessId : note.entityId, tenantId }).select('name').lean();
      const event = updated ? 'CONVERSATION_UPDATED' : 'CONVERSATION_ADDED';
      await this.notifications.sendImmediate({
        tenantId, recipient: String(target._id), channel: 'push', category: 'transactional', templateCode: event,
        variables: { title: updated ? 'Conversation updated' : 'New conversation', body: updated ? 'A conversation has been updated.' : 'A new conversation has been added.', businessName: lead?.name ?? '', actionUrl: `/${isFollowUp ? 'follow-ups' : 'businesses'}/${note.entityId}` },
        idempotencyKey: `${event}:${note._id}:${target._id}:${new Date(note.updatedAt).getTime()}`,
      });
    } catch {
      this.logger.warn(`Unable to send conversation notification for ${note._id}`);
    }
  }

  /**
   * Delete note
   */
  async delete(
    tenantId: string,
    id: string,
  ): Promise<{ message: string }> {
    this.logger.log(
      `Deleting note. Note ID: ${id}, Tenant ID: ${tenantId}`,
    );

    if (!Types.ObjectId.isValid(id)) {
      this.logger.warn(
        `Invalid note ID while deleting: ${id}, Tenant ID: ${tenantId}`,
      );

      throw new NotFoundException(
        'Invalid note id.',
      );
    }

    const note = await this.mongo.models.note
      .findOneAndDelete({
        _id: id,
        tenantId: this.mongo.toObjectId(tenantId),
      })
      .exec();

    if (!note) {
      this.logger.warn(
        `Note not found while deleting. Note ID: ${id}, Tenant ID: ${tenantId}`,
      );

      throw new NotFoundException(
        'Note not found.',
      );
    }

    this.logger.log(
      `Note deleted successfully. Note ID: ${id}, Tenant ID: ${tenantId}`,
    );

    return {
      message: 'Note deleted successfully.',
    };
  }

async getBusinessFollowUpNotes(
  tenantId: string,
  businessId: string,
  query: GetBusinessFollowUpNotesQueryDto
) {
  const tenantObjectId = this.mongo.toObjectId(tenantId);
  const businessObjectId = this.mongo.toObjectId(businessId);

  const page = Number(query.page) || 1;
  const limit = Number(query.limit) || 10;
  const skip = (page - 1) * limit;

  const [result] = await this.mongo.models.followUp.aggregate([
    // 1. Filter active followups
    {
      $match: {
        tenantId: tenantObjectId,
        businessId: businessObjectId,
        isActive: true,
      },
    },

    // 2. Select required followup fields
    {
      $project: {
        _id: 1,
        status: 1,
        scheduledAt: 1,
      },
    },

    // 3. Fetch notes related to followups
    {
      $lookup: {
        from: "notes",
        localField: '_id',
        foreignField: 'entityId',
        pipeline: [
          {
            $match: {
              tenantId: tenantObjectId,
              entityType: NoteEntityType.FOLLOW_UP,
            },
          },
        ],
        as: 'notes',
      },
    },

    // 4. Flatten notes
    {
      $unwind: '$notes',
    },

    // 5. Restructure response
    {
      $replaceRoot: {
        newRoot: {
          $mergeObjects: [
            '$notes',
            {
              entity: {
                _id: '$_id',
                status: '$status',
                scheduledAt: '$scheduledAt',
              },
            },
          ],
        },
      },
    },

    // 6. Remove original entityId
    {
      $project: {
        entityId: 0,
      },
    },

    // 7. Pagination and total count
    {
      $facet: {
        data: [
          {
            $sort: {
              createdAt: -1,
              _id: -1,
            },
          },
          {
            $skip: skip,
          },
          {
            $limit: limit,
          },

          // Populate createdBy only for paginated notes
          {
            $lookup: {
              from: "users",
              localField: 'createdBy',
              foreignField: '_id',
              pipeline: [
                {
                  $project: {
                    _id: 1,
                    fullName: 1,
                    email: 1,
                  },
                },
              ],
              as: 'createdBy',
            },
          },
          {
            $unwind: {
              path: '$createdBy',
              preserveNullAndEmptyArrays: true,
            },
          },
        ],

        totalCount: [
          {
            $count: 'count',
          },
        ],
      },
    },

    // 8. Format final response
    {
      $project: {
        data: 1,
        total: {
          $ifNull: [
            { $arrayElemAt: ['$totalCount.count', 0] },
            0,
          ],
        },
      },
    },
  ]);

  return {
    data: result?.data ?? [],
    total: result?.total ?? 0
  };
}
}