// Author: RAUSHAN KUMAR CHAUDHARY
import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { HostTask, ServerToolsOverview } from '@servix/types';
import { z } from 'zod';
import { RequireStepUp } from '../../../../core/auth/step-up.js';
import { HostActions } from '../../../../core/host-agent/host-actions.js';
import { zod } from '../../../../core/http/zod-validation.pipe.js';
import { RequirePermission } from '../../../../core/rbac/rbac.js';

type Json = Record<string, unknown>;

/** The tools to install, by key (the host agent knows which ones exist). */
const installSchema = z.looseObject({ keys: z.array(z.string()).min(1, 'Tick at least one tool').meta({ example: ['smartmontools', 'nvme-cli'] }) });

/**
 * My Server › Settings › Server Tools: the host programs the panel's pages
 * work with, and installing the ticked ones as one background task.
 * Read: server:read. Install: server:manage + step-up, recorded in the audit log.
 */
@ApiTags('Tools')
@Controller('server/settings/tools')
export class ServerToolsController {
  constructor(private readonly host: HostActions) {}

  @ApiOperation({ summary: 'List the server tools and whether each is installed' })
  @Get()
  @RequirePermission('server:read')
  overview(): Promise<ServerToolsOverview> {
    return this.host.agent.get<ServerToolsOverview>('/v1/tools', 30_000);
  }

  @ApiOperation({ summary: 'Install server tools' })
  @Post('install')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  install(@Body(zod(installSchema)) body: Json) {
    const keys = Array.isArray(body.keys) ? body.keys.filter((k): k is string => typeof k === 'string').join(', ').slice(0, 300) : '';
    return this.host.run<HostTask>('tools.install', 'tools', `Started installing server tools: ${keys}`, '/v1/tools/install', body, 60_000);
  }
}
