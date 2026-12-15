// Author: RAUSHAN KUMAR CHAUDHARY
import { Body, Controller, Get, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ntpEnabledSchema, ntpServersSchema, timeZoneSchema } from '@servix/validation';
import type { z } from 'zod';
import type { TimeSettings, TimeSyncOverview } from '@servix/types';
import { zod } from '../../../../core/http/zod-validation.pipe.js';
import { HostActions } from '../../../../core/host-agent/host-actions.js';
import { HostAgentClient } from '../../../../core/host-agent/host-agent.client.js';
import { RequirePermission } from '../../../../core/rbac/rbac.js';

/**
 * My Server › Settings › Time (shared by the System page's Time & Date panel
 * and the Time Synchronization page). Reads: server:read; changes: server:manage.
 */
@ApiTags('Server Settings › Time')
@Controller('server/time')
export class ServerTimeController {
  constructor(
    private readonly agent: HostAgentClient,
    private readonly host: HostActions,
  ) {}

  /** The System page's Time & Date panel (host clock, NTP daemon state). */
  @ApiOperation({ summary: 'Get the time zone, clock and NTP state' })
  @Get()
  @RequirePermission('server:read')
  overview(): Promise<TimeSettings> {
    return this.agent.get<TimeSettings>('/v1/time');
  }

  /** The Time Synchronization page (per-server stats, logs, intervals). */
  @ApiOperation({ summary: 'Get time synchronization details' })
  @Get('overview')
  @RequirePermission('server:read')
  sync(): Promise<TimeSyncOverview> {
    return this.agent.get<TimeSyncOverview>('/v1/time/overview');
  }

  /** Recorded per-server offset samples — the NTP Server Health chart. */
  @ApiOperation({ summary: 'Get the clock offset history' })
  @Get('history')
  @RequirePermission('server:read')
  history(): Promise<{ at: string; offsets: Record<string, number | null> }[]> {
    return this.agent.get('/v1/time/history');
  }

  @ApiOperation({ summary: 'List time zones' })
  @Get('zones')
  @RequirePermission('server:read')
  zones(): Promise<string[]> {
    return this.agent.get<string[]>('/v1/time/zones');
  }

  @ApiOperation({ summary: 'Set the time zone' })
  @Post('zone')
  @RequirePermission('server:manage')
  setZone(@Body(zod(timeZoneSchema)) body: z.infer<typeof timeZoneSchema>) {
    return this.host.run('time.zone', 'time', 'Changed the time zone', '/v1/time/zone', body);
  }

  @ApiOperation({ summary: 'Turn NTP on or off' })
  @Post('ntp')
  @RequirePermission('server:manage')
  setNtp(@Body(zod(ntpEnabledSchema)) body: z.infer<typeof ntpEnabledSchema>) {
    return this.host.run('time.ntp', 'time', 'Changed time synchronization', '/v1/time/ntp', body);
  }

  @ApiOperation({ summary: 'Set the NTP servers' })
  @Post('servers')
  @RequirePermission('server:manage')
  setServers(@Body(zod(ntpServersSchema)) body: z.infer<typeof ntpServersSchema>) {
    return this.host.run('time.servers', 'time', 'Changed the time servers', '/v1/time/servers', body);
  }

  @ApiOperation({ summary: 'Synchronize the clock now' })
  @Post('sync')
  @RequirePermission('server:manage')
  syncNow() {
    return this.host.run('time.sync', 'time', 'Synchronized the clock now', '/v1/time/sync', {});
  }
}
