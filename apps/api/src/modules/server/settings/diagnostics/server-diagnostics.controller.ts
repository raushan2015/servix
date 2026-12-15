// Author: RAUSHAN KUMAR CHAUDHARY
import { Body, Controller, Get, HttpCode, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import type { DiagnosticsOverview } from '@servix/types';
import { zod } from '../../../../core/http/zod-validation.pipe.js';
import { RequirePermission } from '../../../../core/rbac/rbac.js';
import { HostAgentClient } from '../../../../core/host-agent/host-agent.client.js';

const toolSchema = z.object({ tool: z.enum(['system', 'hardware', 'network', 'storage', 'service', 'performance']) });

/**
 * My Server › Settings › Diagnostics. Reads: server:read;
 * running checks (which write reports on the host): server:manage.
 */
@ApiTags('Server Settings › Diagnostics')
@Controller('server/diagnostics')
export class ServerDiagnosticsController {
  constructor(private readonly agent: HostAgentClient) {}

  @ApiOperation({ summary: 'Get the diagnostics overview' })
  @Get()
  @RequirePermission('server:read')
  overview(): Promise<DiagnosticsOverview> {
    return this.agent.get<DiagnosticsOverview>('/v1/diagnostics');
  }

  @ApiOperation({ summary: 'List diagnostic reports' })
  @Get('reports')
  @RequirePermission('server:read')
  reports() {
    return this.agent.get('/v1/diagnostics/reports');
  }

  @ApiOperation({ summary: 'Get a diagnostic report' })
  @Get('report')
  @RequirePermission('server:read')
  report(@Query('id', zod(z.string().uuid())) id: string) {
    return this.agent.get(`/v1/diagnostics/report?id=${encodeURIComponent(id)}`);
  }

  @ApiOperation({ summary: 'Run every diagnostic' })
  @Post('run-all')
  @HttpCode(200)
  @RequirePermission('server:manage')
  runAll() {
    return this.agent.post('/v1/diagnostics/run-all', {}, 120_000);
  }

  @ApiOperation({ summary: 'Run one diagnostic tool' })
  @Post('tool')
  @HttpCode(200)
  @RequirePermission('server:manage')
  tool(@Body(zod(toolSchema)) body: z.infer<typeof toolSchema>) {
    return this.agent.post('/v1/diagnostics/tool', body, 120_000);
  }
}
