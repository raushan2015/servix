// Author: RAUSHAN KUMAR CHAUDHARY
import { Body, Controller, Get, HttpCode, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { customServiceSchema, serviceActionSchema, serviceCommandSchema, serviceLogsQuery, serviceNameQuery, serviceOverrideSchema, serviceStartupSchema } from '@servix/validation';
import type { z } from 'zod';
import { RequireStepUp } from '../../../../core/auth/step-up.js';
import { zod } from '../../../../core/http/zod-validation.pipe.js';
import { RequirePermission } from '../../../../core/rbac/rbac.js';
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

/**
 * My Server › Settings › Services (systemd, OpenRC, SysV and Slackware rc
 * scripts). Reads: server:read. Changes: server:manage; commands, overrides,
 * and creating or deleting services also need step-up. The host agent refuses
 * to stop or disable services the server or Servix depend on.
 */
@ApiTags('Server Settings › Services')
@Controller('server/services')
export class ServerServicesController {
  constructor(
    private readonly createServiceCmd: CreateServiceCommand,
    private readonly daemonReloadCmd: DaemonReloadCommand,
    private readonly deleteServiceCmd: DeleteServiceCommand,
    private readonly runServiceCommandCmd: RunServiceCommandCommand,
    private readonly saveServiceOverrideCmd: SaveServiceOverrideCommand,
    private readonly serviceActionCmd: ServiceActionCommand,
    private readonly setServiceStartupCmd: SetServiceStartupCommand,
    private readonly serviceDetailQ: ServiceDetailQuery,
    private readonly serviceLogsQ: ServiceLogsQuery,
    private readonly serviceOverrideQ: ServiceOverrideQuery,
    private readonly servicesOverviewQ: ServicesOverviewQuery,
  ) {}

  @ApiOperation({ summary: 'List services and the health of the important ones' })
  @Get()
  @RequirePermission('server:read')
  overview() {
    return this.servicesOverviewQ.run();
  }

  @ApiOperation({ summary: 'Get a service: PID, memory, CPU, unit file, dependencies' })
  @Get('detail')
  @RequirePermission('server:read')
  detail(@Query(zod(serviceNameQuery)) q: z.infer<typeof serviceNameQuery>) {
    return this.serviceDetailQ.run(q.name);
  }

  @ApiOperation({ summary: 'Get a service\'s recent log lines' })
  @Get('logs')
  @RequirePermission('server:read')
  logs(@Query(zod(serviceLogsQuery)) q: z.infer<typeof serviceLogsQuery>) {
    return this.serviceLogsQ.run(q.name, q.lines);
  }

  @ApiOperation({ summary: 'Get a service\'s override (systemd drop-in)' })
  @Get('override')
  @RequirePermission('server:read')
  override(@Query(zod(serviceNameQuery)) q: z.infer<typeof serviceNameQuery>) {
    return this.serviceOverrideQ.run(q.name);
  }

  @ApiOperation({ summary: 'Start, stop, restart or reload a service' })
  @Post('action')
  @HttpCode(200)
  @RequirePermission('server:manage')
  action(@Body(zod(serviceActionSchema)) body: z.infer<typeof serviceActionSchema>) {
    return this.serviceActionCmd.execute(body);
  }

  @ApiOperation({ summary: 'Start a service at boot, not, or mask it' })
  @Post('startup')
  @HttpCode(200)
  @RequirePermission('server:manage')
  startup(@Body(zod(serviceStartupSchema)) body: z.infer<typeof serviceStartupSchema>) {
    return this.setServiceStartupCmd.execute(body);
  }

  @ApiOperation({ summary: 'Run an allowed systemctl command for a service' })
  @Post('command')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  command(@Body(zod(serviceCommandSchema)) body: z.infer<typeof serviceCommandSchema>) {
    return this.runServiceCommandCmd.execute(body);
  }

  @ApiOperation({ summary: 'Reload systemd (daemon-reload)' })
  @Post('daemon-reload')
  @HttpCode(200)
  @RequirePermission('server:manage')
  daemonReload() {
    return this.daemonReloadCmd.execute();
  }

  @ApiOperation({ summary: 'Save or remove a service\'s override' })
  @Post('override')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  saveOverride(@Body(zod(serviceOverrideSchema)) body: z.infer<typeof serviceOverrideSchema>) {
    return this.saveServiceOverrideCmd.execute(body);
  }

  @ApiOperation({ summary: 'Create a service for a program' })
  @Post('create')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  create(@Body(zod(customServiceSchema)) body: z.infer<typeof customServiceSchema>) {
    return this.createServiceCmd.execute(body);
  }

  @ApiOperation({ summary: 'Delete a service created here' })
  @Post('delete')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  remove(@Body(zod(serviceNameQuery)) body: z.infer<typeof serviceNameQuery>) {
    return this.deleteServiceCmd.execute(body);
  }
}
