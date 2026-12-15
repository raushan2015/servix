// Author: RAUSHAN KUMAR CHAUDHARY
import { Module } from '@nestjs/common';
import { CheckUpdatesCommand } from './commands/check-updates.command.js';
import { StartUpgradeCommand } from './commands/start-upgrade.command.js';
import { HostTaskQuery } from './queries/host-task.query.js';
import { ServerPackagesController } from './server-packages.controller.js';

@Module({ controllers: [ServerPackagesController], providers: [CheckUpdatesCommand, StartUpgradeCommand, HostTaskQuery] })
export class ServerPackagesModule {}
