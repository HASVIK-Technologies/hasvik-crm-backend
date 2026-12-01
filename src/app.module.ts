import { CrmNotificationModule } from './notification/crm-notification.module';
import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { MongoModule } from '@hasvik-technologies/shared-services/mongo';
import { MongoModels } from './mongo/mongo.models';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { BusinessModule } from './business/business.module';
import { FollowupModule } from './followup/followup.module';
import { CategoryModule } from './category/category.module';
import { NoteModule } from './note/note.module';
import { AuditLogModule } from './audit-log/audit-log.module';
import { UserModule } from './user/user.module';
import { AuthModule } from './auth/auth.module';
import { RefreshTokenModule } from './refresh-token/refresh-token.module';
import { SubscriptionModule } from './subscription/subscription.module';
import { SubscriptionPlanModule } from './subscription-plan/subscription-plan.module';
import { TenantModule } from './tenant/tenant.module';
import { ScheduleModule } from '@nestjs/schedule';
import { ReminderModule } from './workers/reminder/reminder.module';
import { TagModule } from './tag/tag.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: process.env.STAGE === 'local' ? ['.env.local', '.env'] : ['.env'],
    }),

    ScheduleModule.forRoot(),
    MongoModule.forRootAsync<MongoModels>({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        uri: config.get<string>('MONGO_URI'),
        models: (connection) => new MongoModels(connection),
        autoConnect: false,
        autoDisconnect: false,
        initializeModels: false,
      }),
    }),
    CrmNotificationModule,
    BusinessModule,
    FollowupModule,
    CategoryModule,
    NoteModule,
    AuditLogModule,
    UserModule,
    AuthModule,
    RefreshTokenModule,
    SubscriptionModule,
    SubscriptionPlanModule,
    TenantModule,
    ReminderModule,
    TagModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
