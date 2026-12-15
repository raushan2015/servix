// Author: RAUSHAN KUMAR CHAUDHARY
import { Controller, Get, HttpCode, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequireStepUp } from '../../core/auth/step-up.js';
import { RequirePermission } from '../../core/rbac/rbac.js';
import { CheckUpdateCommand } from './commands/check-update.command.js';
import { StartUpdateInstallCommand } from './commands/start-update-install.command.js';
import { GetUpdateInstallQuery } from './queries/get-update-install.query.js';
import { GetUpdateQuery } from './queries/get-update.query.js';

/** Whether a newer version of the panel exists (the top bar's Update button, profile menu › Check for Updates). */
@ApiTags('Updates')
@Controller('updates')
export class UpdatesController {
  constructor(
    private readonly status: GetUpdateQuery,
    private readonly checkNow: CheckUpdateCommand,
    private readonly installProgress: GetUpdateInstallQuery,
    private readonly startInstall: StartUpdateInstallCommand,
  ) {}

  @ApiOperation({ summary: 'Get the running version and the newest one' })
  @Get()
  get() {
    return this.status.run();
  }

  @ApiOperation({ summary: 'Check for a new version now' })
  @Post('check')
  @HttpCode(200)
  check() {
    return this.checkNow.execute();
  }

  @ApiOperation({ summary: 'Get the progress of an update' })
  @Get('install')
  @RequirePermission('server:manage')
  getInstall() {
    return this.installProgress.run();
  }

  /** The owner of the server, with their password confirmed: it replaces the software the server runs. */
  @ApiOperation({ summary: 'Install the newest version' })
  @Post('install')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  install() {
    return this.startInstall.execute();
  }
}
