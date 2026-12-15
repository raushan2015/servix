// Author: RAUSHAN KUMAR CHAUDHARY
import { Global, Module } from '@nestjs/common';
import { PrismaService } from './prisma.service.js';
import { createTenantDb, TENANT_DB } from './tenant-db.js';

/** PrismaService (unscoped — system code only) and TENANT_DB (scoped — use in services). */
@Global()
@Module({
  providers: [
    PrismaService,
    { provide: TENANT_DB, inject: [PrismaService], useFactory: (prisma: PrismaService) => createTenantDb(prisma) },
  ],
  exports: [PrismaService, TENANT_DB],
})
export class DatabaseModule {}
