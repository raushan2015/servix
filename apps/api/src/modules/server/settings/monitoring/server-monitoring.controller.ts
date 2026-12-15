// Author: RAUSHAN KUMAR CHAUDHARY
import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import type { MonitoringOverviewData } from '@servix/types';
import { zod } from '../../../../core/http/zod-validation.pipe.js';
import { RequirePermission } from '../../../../core/rbac/rbac.js';
import { HostActions } from '../../../../core/host-agent/host-actions.js';
import { HostAgentClient } from '../../../../core/host-agent/host-agent.client.js';

const ruleSchema = z.object({
  rule: z.object({
    id: z.string().max(64).optional(),
    ruleName: z.string().trim().min(1).max(120),
    metric: z.enum(['CPU', 'Memory', 'Swap', 'Load', 'Disk', 'Filesystem', 'Temperature', 'Certificate', 'Service', 'Container', 'Backup', 'SMART']),
    condition: z.enum(['>', '>=', '<', '<=', '=']).default('>'),
    threshold: z.string().max(16),
    duration: z.string().max(16).default('5 min'),
    active: z.boolean().default(true),
  }),
});
const idSchema = z.object({ id: z.string().min(1).max(64) });
const channelSchema = z.object({
  channel: z.object({
    id: z.string().max(64).optional(),
    channel: z.enum(['Email', 'Slack', 'Discord', 'Telegram', 'Push (Web)']),
    status: z.enum(['Enabled', 'Disabled']),
    details: z.string().trim().max(500),
  }),
});
const servicesSchema = z.object({ units: z.array(z.string().trim().min(1).max(120)).max(60) });

/**
 * My Server › Settings › Monitoring & Alerts. Reads: server:read;
 * rules/channels/services changes: server:manage.
 */
@ApiTags('Server Settings › Monitoring & Alerts')
@Controller('server/monitoring')
export class ServerMonitoringController {
  constructor(
    private readonly agent: HostAgentClient,
    private readonly host: HostActions,
  ) {}

  @ApiOperation({ summary: 'Get monitoring rules, channels and alerts' })
  @Get()
  @RequirePermission('server:read')
  overview(): Promise<MonitoringOverviewData> {
    return this.agent.get<MonitoringOverviewData>('/v1/monitoring', 45_000);
  }

  @ApiOperation({ summary: 'Save an alert rule' })
  @Post('rules')
  @HttpCode(200)
  @RequirePermission('server:manage')
  saveRule(@Body(zod(ruleSchema)) body: z.infer<typeof ruleSchema>) {
    return this.host.run('monitoring.rule.save', 'monitoring', 'Saved an alert rule', '/v1/monitoring/rules', body);
  }

  @ApiOperation({ summary: 'Delete an alert rule' })
  @Post('rules/delete')
  @HttpCode(200)
  @RequirePermission('server:manage')
  deleteRule(@Body(zod(idSchema)) body: z.infer<typeof idSchema>) {
    return this.host.run('monitoring.rule.delete', 'monitoring', 'Deleted an alert rule', '/v1/monitoring/rules/delete', body);
  }

  @ApiOperation({ summary: 'Save an alert channel' })
  @Post('channels')
  @HttpCode(200)
  @RequirePermission('server:manage')
  saveChannel(@Body(zod(channelSchema)) body: z.infer<typeof channelSchema>) {
    return this.host.run('monitoring.channel.save', 'monitoring', 'Saved an alert channel', '/v1/monitoring/channels', body);
  }

  @ApiOperation({ summary: 'Delete an alert channel' })
  @Post('channels/delete')
  @HttpCode(200)
  @RequirePermission('server:manage')
  deleteChannel(@Body(zod(idSchema)) body: z.infer<typeof idSchema>) {
    return this.host.run('monitoring.channel.delete', 'monitoring', 'Deleted an alert channel', '/v1/monitoring/channels/delete', body);
  }

  @ApiOperation({ summary: 'Send a test alert' })
  @Post('channels/test')
  @HttpCode(200)
  @RequirePermission('server:manage')
  testChannel(@Body(zod(idSchema)) body: z.infer<typeof idSchema>) {
    return this.agent.post('/v1/monitoring/channels/test', body);
  }

  @ApiOperation({ summary: 'Save the services to watch' })
  @Post('services')
  @HttpCode(200)
  @RequirePermission('server:manage')
  saveServices(@Body(zod(servicesSchema)) body: z.infer<typeof servicesSchema>) {
    return this.host.run('monitoring.services', 'monitoring', 'Changed the monitored services', '/v1/monitoring/services', body);
  }
}
