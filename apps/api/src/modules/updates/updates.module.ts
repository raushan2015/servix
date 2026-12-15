// Author: RAUSHAN KUMAR CHAUDHARY
import { Module } from '@nestjs/common';
import { CheckUpdateCommand } from './commands/check-update.command.js';
import { StartUpdateInstallCommand } from './commands/start-update-install.command.js';
import { GetUpdateInstallQuery } from './queries/get-update-install.query.js';
import { GetUpdateQuery } from './queries/get-update.query.js';
import { UpdateChecker } from './shared/update-checker.js';
import { UpdatesController } from './updates.controller.js';

@Module({ controllers: [UpdatesController], providers: [UpdateChecker, GetUpdateQuery, CheckUpdateCommand, GetUpdateInstallQuery, StartUpdateInstallCommand] })
export class UpdatesModule {}
