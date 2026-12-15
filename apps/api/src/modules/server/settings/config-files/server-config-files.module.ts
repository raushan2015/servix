// Author: RAUSHAN KUMAR CHAUDHARY
import { Module } from '@nestjs/common';
import { RestoreConfigFileCommand } from './commands/restore-config-file.command.js';
import { WriteConfigFileCommand } from './commands/write-config-file.command.js';
import { ConfigDirQuery } from './queries/config-dir.query.js';
import { ConfigFileQuery } from './queries/config-file.query.js';
import { ListConfigBackupsQuery } from './queries/list-config-backups.query.js';
import { ServerConfigFilesController } from './server-config-files.controller.js';

@Module({ controllers: [ServerConfigFilesController], providers: [RestoreConfigFileCommand, WriteConfigFileCommand, ConfigDirQuery, ConfigFileQuery, ListConfigBackupsQuery] })
export class ServerConfigFilesModule {}
