// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable, type OnModuleDestroy } from '@nestjs/common';
import { pgAdapter, PrismaClient } from '@servix/database';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleDestroy {
  constructor() {
    super({ adapter: pgAdapter() });
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}
