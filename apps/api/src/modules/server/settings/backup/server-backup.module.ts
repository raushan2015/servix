// Author: RAUSHAN KUMAR CHAUDHARY
import { Module } from '@nestjs/common';
import { ServerBackupController } from './server-backup.controller.js';
import { ServerBtrfsController } from './server-btrfs.controller.js';
import { ServerLvmController } from './server-lvm.controller.js';
import { ServerSnapshotSchedulesController } from './server-snapshot-schedules.controller.js';
import { ServerZfsController } from './server-zfs.controller.js';

@Module({
  controllers: [ServerBackupController, ServerZfsController, ServerBtrfsController, ServerLvmController, ServerSnapshotSchedulesController],
})
export class ServerBackupModule {}
