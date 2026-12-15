// Author: RAUSHAN KUMAR CHAUDHARY
import { Module } from '@nestjs/common';
import { CreateServiceCommand } from './commands/create-service.command.js';
import { DaemonReloadCommand } from './commands/daemon-reload.command.js';
import { DeleteServiceCommand } from './commands/delete-service.command.js';
import { RunServiceCommandCommand } from './commands/run-service-command.command.js';
import { SaveServiceOverrideCommand } from './commands/save-service-override.command.js';
import { ServiceActionCommand } from './commands/service-action.command.js';
import { SetServiceStartupCommand } from './commands/set-service-startup.command.js';
import { ServiceDetailQuery } from './queries/service-detail.query.js';
import { ServiceLogsQuery } from './queries/service-logs.query.js';
import { ServiceOverrideQuery } from './queries/service-override.query.js';
import { ServicesOverviewQuery } from './queries/services-overview.query.js';
import { ServerServicesController } from './server-services.controller.js';

@Module({ controllers: [ServerServicesController], providers: [CreateServiceCommand, DaemonReloadCommand, DeleteServiceCommand, RunServiceCommandCommand, SaveServiceOverrideCommand, ServiceActionCommand, SetServiceStartupCommand, ServiceDetailQuery, ServiceLogsQuery, ServiceOverrideQuery, ServicesOverviewQuery] })
export class ServerServicesModule {}
