// Author: RAUSHAN KUMAR CHAUDHARY
import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import type { SnapshotSchedulesOverview } from '@servix/types';
import { HostActions } from '../../../../core/host-agent/host-actions.js';
import { HostAgentClient } from '../../../../core/host-agent/host-agent.client.js';
import { zod } from '../../../../core/http/zod-validation.pipe.js';
import { RequirePermission } from '../../../../core/rbac/rbac.js';

const id = z.object({ id: z.uuid() });
const saveSchema = z.object({
  id: z.uuid().optional(),
  kind: z.enum(['zfs', 'btrfs', 'lvm']),
  target: z.string().trim().min(1).max(300).regex(/^[A-Za-z0-9._@+:/-]+$/).meta({ example: 'tank/media' }),
  /** Only what the activity log calls it. */
  label: z.string().max(300).optional(),
  schedule: z.enum(['hourly', 'daily', 'weekly', 'monthly']),
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).default('00:00'),
  weekday: z.number().int().min(0).max(6).default(0),
  keep: z.number().int().min(1).max(1000),
  recursive: z.boolean().optional(),
  active: z.boolean().optional(),
});
const named = id.extend({ label: z.string().max(300).optional() });
const activeSchema = named.extend({ active: z.boolean() });

/**
 * Snapshots of ZFS datasets, Btrfs subvolumes and LVM volumes taken on a
 * schedule (Backup & Recovery › Manage RAID › Scheduled snapshots). A snapshot
 * loses nothing and a schedule only deletes snapshots it took itself:
 * server:manage, no step-up.
 */
@ApiTags('Server Settings › Backup & Recovery')
@Controller('server/backup/snapshot-schedules')
export class ServerSnapshotSchedulesController {
  constructor(
    private readonly agent: HostAgentClient,
    private readonly host: HostActions,
  ) {}

  @ApiOperation({ summary: 'List snapshot schedules' })
  @Get()
  @RequirePermission('server:read')
  overview() {
    return this.agent.get<SnapshotSchedulesOverview>('/v1/backup/snapshot-schedules', 90_000);
  }

  @ApiOperation({ summary: 'Save a snapshot schedule' })
  @Post()
  @HttpCode(200)
  @RequirePermission('server:manage')
  save(@Body(zod(saveSchema)) body: z.infer<typeof saveSchema>) {
    return this.host.run<{ id: string }>('backup.snapshot-schedule.save', body.target, `${body.id ? 'Changed' : 'Added'} the ${body.schedule} snapshot schedule of ${body.label ?? body.target} (keeps ${body.keep})`, '/v1/backup/snapshot-schedules', body, 90_000);
  }

  @ApiOperation({ summary: 'Delete a snapshot schedule' })
  @Post('delete')
  @HttpCode(200)
  @RequirePermission('server:manage')
  delete(@Body(zod(named)) body: z.infer<typeof named>) {
    return this.host.run<{ ok: true }>('backup.snapshot-schedule.delete', body.label ?? body.id, `Deleted the snapshot schedule of ${body.label ?? body.id}`, '/v1/backup/snapshot-schedules/delete', body, 60_000);
  }

  @ApiOperation({ summary: 'Turn a snapshot schedule on or off' })
  @Post('active')
  @HttpCode(200)
  @RequirePermission('server:manage')
  active(@Body(zod(activeSchema)) body: z.infer<typeof activeSchema>) {
    return this.host.run<{ ok: true }>('backup.snapshot-schedule.active', body.label ?? body.id, `${body.active ? 'Resumed' : 'Paused'} the snapshot schedule of ${body.label ?? body.id}`, '/v1/backup/snapshot-schedules/active', body, 60_000);
  }

  @ApiOperation({ summary: 'Run a snapshot schedule now' })
  @Post('run')
  @HttpCode(200)
  @RequirePermission('server:manage')
  run(@Body(zod(named)) body: z.infer<typeof named>) {
    return this.host.run<{ ok: true; message: string }>('backup.snapshot-schedule.run', body.label ?? body.id, `Took a scheduled snapshot of ${body.label ?? body.id} now`, '/v1/backup/snapshot-schedules/run', body, 10 * 60_000);
  }
}
