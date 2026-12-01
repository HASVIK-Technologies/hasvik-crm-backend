import { Injectable, OnApplicationBootstrap, OnApplicationShutdown } from '@nestjs/common';
import { MongoService } from '@hasvik-technologies/shared-services/mongo';
import type { MongoModels } from './mongo/mongo.models';

@Injectable()
export class AppService implements OnApplicationBootstrap, OnApplicationShutdown {
  
  constructor(private readonly mongoService: MongoService<MongoModels>) {}

  async onApplicationBootstrap() {
    await this.mongoService.connect();
  }

  async onApplicationShutdown() {
    await this.mongoService.disconnect();
  }
  
  getHello(): string {
    return 'Hello World!';
  }
}
