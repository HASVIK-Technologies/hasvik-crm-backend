import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MongoService } from '@hasvik-technologies/shared-services/mongo';
import type { MongoModels } from '../mongo/mongo.models';
import { AuditLogService as SharedAuditLogService } from '@hasvik-technologies/shared-services/audit-log/audit-log.service';
export type { CreateAuditLogRequest } from '@hasvik-technologies/shared-services/audit-log/audit-log.service';
@Injectable()
export class AuditLogService extends SharedAuditLogService {
 constructor(mongo: MongoService<MongoModels>, config: ConfigService) { super(mongo, config); }
}
