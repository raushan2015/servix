// Author: RAUSHAN KUMAR CHAUDHARY
import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import type { HostTask, ZfsOverview } from '@servix/types';
import { zod } from '../../../../core/http/zod-validation.pipe.js';
import { RequirePermission } from '../../../../core/rbac/rbac.js';
import { HostAgentClient } from '../../../../core/host-agent/host-agent.client.js';
import { RequireStepUp } from '../../../../core/auth/step-up.js';
import { HostActions } from '../../../../core/host-agent/host-actions.js';

const device = z.string().trim().regex(/^\/dev\/[A-Za-z0-9._/-]+$/).max(80).meta({ example: '/dev/sdb' });
/** A drive as the pool names it: a path, or a number when the drive is gone. */
const member = z.string().trim().regex(/^(\/dev\/[A-Za-z0-9._/-]+|\d+)$/).max(80).meta({ example: '/dev/sdc' });
const poolName = z.string().trim().regex(/^[A-Za-z][A-Za-z0-9_.-]*$/).max(41).meta({ example: 'tank' });
const part = z.string().trim().regex(/^[A-Za-z0-9][A-Za-z0-9_.:-]*$/).meta({ example: 'media' }).max(61);
const datasetName = z.string().trim().regex(/^[A-Za-z][A-Za-z0-9_.:-]*(\/[A-Za-z0-9][A-Za-z0-9_.:-]*)*$/).max(200).meta({ example: 'tank/media' });
const snapshotName = z.string().trim().regex(/^[A-Za-z][A-Za-z0-9_.:/-]*@[A-Za-z0-9][A-Za-z0-9_.:-]*$/).meta({ example: 'tank/media@daily-2026-01-31' }).max(260);
const compression = z.enum(['on', 'off', 'lz4', 'zstd', 'gzip']);
const quota = z.number().int().min(1024 * 1024).nullable();

const pool = z.object({ pool: poolName });
const createSchema = z.object({
  name: poolName,
  layout: z.enum(['stripe', 'mirror', 'raidz1', 'raidz2', 'raidz3']),
  devices: z.array(device).min(1).max(64),
  mountPoint: z.string().trim().max(200).optional(),
});
const scrubSchema = pool.extend({ stop: z.boolean().optional() });
const importSchema = z.object({ id: z.string().trim().regex(/^\d+$/).meta({ example: '15891396741232768915' }).max(24), name: poolName, force: z.boolean().optional() });
const addDeviceSchema = pool.extend({ device, as: z.enum(['mirror', 'replace', 'spare', 'stripe']), target: member.optional() });
const memberSchema = pool.extend({ device: member });
const onlineSchema = memberSchema.extend({ online: z.boolean() });
const createDatasetSchema = z.object({ parent: datasetName, name: part, compression: compression.optional(), quotaBytes: quota.optional() });
const updateDatasetSchema = z.object({ dataset: datasetName, compression: compression.optional(), quotaBytes: quota.optional() });
const datasetSchema = z.object({ dataset: datasetName });
const createSnapshotSchema = z.object({ dataset: datasetName, name: part.optional(), recursive: z.boolean().optional() });
const snapshotSchema = z.object({ snapshot: snapshotName });

const AS = { mirror: 'as a mirror of', replace: 'in place of', spare: 'as a spare', stripe: 'as more space' } as const;

/**
 * ZFS pools, datasets and snapshots (Backup & Recovery › Manage RAID). Reads:
 * server:read. Everything that erases drives or loses data also needs step-up.
 */
@ApiTags('Server Settings › Backup & Recovery')
@Controller('server/backup/zfs')
export class ServerZfsController {
  constructor(
    private readonly agent: HostAgentClient,
    private readonly host: HostActions,
  ) {}

  @ApiOperation({ summary: 'Get ZFS pools, datasets and snapshots' })
  @Get()
  @RequirePermission('server:read')
  overview() {
    return this.agent.get<ZfsOverview>('/v1/backup/zfs', 90_000);
  }

  @ApiOperation({ summary: 'Install ZFS' })
  @Post('install')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  install() {
    return this.host.run<HostTask>('backup.zfs.install', 'zfs', 'Started installing ZFS', '/v1/backup/zfs/install', {});
  }

  @ApiOperation({ summary: 'Create a ZFS pool' })
  @Post('create')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  create(@Body(zod(createSchema)) body: z.infer<typeof createSchema>) {
    return this.host.run<{ name: string; mountPoint: string }>('backup.zfs.create', body.name, `Built ZFS pool ${body.name} (${body.layout}) from ${body.devices.join(', ')}`, '/v1/backup/zfs/create', body, 5 * 60_000);
  }

  @ApiOperation({ summary: 'Destroy a ZFS pool' })
  @Post('destroy')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  destroy(@Body(zod(pool)) body: z.infer<typeof pool>) {
    return this.host.run('backup.zfs.destroy', body.pool, `Destroyed ZFS pool ${body.pool}`, '/v1/backup/zfs/destroy', body, 5 * 60_000);
  }

  @ApiOperation({ summary: 'Scrub a ZFS pool' })
  @Post('scrub')
  @HttpCode(200)
  @RequirePermission('server:manage')
  scrub(@Body(zod(scrubSchema)) body: z.infer<typeof scrubSchema>) {
    return this.host.run('backup.zfs.scrub', body.pool, `${body.stop ? 'Stopped the' : 'Started a'} scrub of ZFS pool ${body.pool}`, '/v1/backup/zfs/scrub', body, 60_000);
  }

  @ApiOperation({ summary: 'Clear a ZFS pool\'s errors' })
  @Post('clear')
  @HttpCode(200)
  @RequirePermission('server:manage')
  clear(@Body(zod(pool)) body: z.infer<typeof pool>) {
    return this.host.run('backup.zfs.clear', body.pool, `Cleared the error counts of ZFS pool ${body.pool}`, '/v1/backup/zfs/clear', body, 90_000);
  }

  @ApiOperation({ summary: 'Export a ZFS pool' })
  @Post('export')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  export(@Body(zod(pool)) body: z.infer<typeof pool>) {
    return this.host.run('backup.zfs.export', body.pool, `Exported ZFS pool ${body.pool}`, '/v1/backup/zfs/export', body, 3 * 60_000);
  }

  @ApiOperation({ summary: 'Import a ZFS pool' })
  @Post('import')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  import(@Body(zod(importSchema)) body: z.infer<typeof importSchema>) {
    return this.host.run('backup.zfs.import', body.name, `Imported ZFS pool ${body.name}`, '/v1/backup/zfs/import', body, 4 * 60_000);
  }

  // A drive added to a pool is erased: step-up.
  @ApiOperation({ summary: 'Add a device to a ZFS pool' })
  @Post('device/add')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  addDevice(@Body(zod(addDeviceSchema)) body: z.infer<typeof addDeviceSchema>) {
    const how = body.as === 'mirror' || body.as === 'replace' ? `${AS[body.as]} ${body.target ?? '?'}` : AS[body.as];
    return this.host.run('backup.zfs.device.add', body.pool, `Added ${body.device} to ZFS pool ${body.pool} ${how}`, '/v1/backup/zfs/device/add', body, 5 * 60_000);
  }

  @ApiOperation({ summary: 'Remove a device from a ZFS pool' })
  @Post('device/remove')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  removeDevice(@Body(zod(memberSchema)) body: z.infer<typeof memberSchema>) {
    return this.host.run('backup.zfs.device.remove', body.pool, `Removed ${body.device} from ZFS pool ${body.pool}`, '/v1/backup/zfs/device/remove', body, 2 * 60_000);
  }

  @ApiOperation({ summary: 'Bring a ZFS device online or offline' })
  @Post('device/online')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  setOnline(@Body(zod(onlineSchema)) body: z.infer<typeof onlineSchema>) {
    return this.host.run('backup.zfs.device.online', body.pool, `Switched ${body.device} ${body.online ? 'on' : 'off'} in ZFS pool ${body.pool}`, '/v1/backup/zfs/device/online', body, 2 * 60_000);
  }

  @ApiOperation({ summary: 'Create a ZFS dataset' })
  @Post('dataset/create')
  @HttpCode(200)
  @RequirePermission('server:manage')
  createDataset(@Body(zod(createDatasetSchema)) body: z.infer<typeof createDatasetSchema>) {
    return this.host.run<{ name: string }>('backup.zfs.dataset.create', `${body.parent}/${body.name}`, `Created ZFS dataset ${body.parent}/${body.name}`, '/v1/backup/zfs/dataset/create', body, 90_000);
  }

  @ApiOperation({ summary: 'Update a ZFS dataset\'s properties' })
  @Post('dataset/update')
  @HttpCode(200)
  @RequirePermission('server:manage')
  updateDataset(@Body(zod(updateDatasetSchema)) body: z.infer<typeof updateDatasetSchema>) {
    return this.host.run('backup.zfs.dataset.update', body.dataset, `Changed the settings of ZFS dataset ${body.dataset}`, '/v1/backup/zfs/dataset/update', body, 2 * 60_000);
  }

  @ApiOperation({ summary: 'Destroy a ZFS dataset' })
  @Post('dataset/destroy')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  destroyDataset(@Body(zod(datasetSchema)) body: z.infer<typeof datasetSchema>) {
    return this.host.run('backup.zfs.dataset.destroy', body.dataset, `Destroyed ZFS dataset ${body.dataset}`, '/v1/backup/zfs/dataset/destroy', body, 3 * 60_000);
  }

  @ApiOperation({ summary: 'Create a ZFS snapshot' })
  @Post('snapshot/create')
  @HttpCode(200)
  @RequirePermission('server:manage')
  createSnapshot(@Body(zod(createSnapshotSchema)) body: z.infer<typeof createSnapshotSchema>) {
    return this.host.run<{ name: string }>('backup.zfs.snapshot.create', body.dataset, `Took a snapshot of ZFS dataset ${body.dataset}`, '/v1/backup/zfs/snapshot/create', body, 90_000);
  }

  // Rolling back throws away every change since the snapshot: step-up.
  @ApiOperation({ summary: 'Roll back to a ZFS snapshot' })
  @Post('snapshot/rollback')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  rollback(@Body(zod(snapshotSchema)) body: z.infer<typeof snapshotSchema>) {
    return this.host.run('backup.zfs.snapshot.rollback', body.snapshot, `Rolled back to ZFS snapshot ${body.snapshot}`, '/v1/backup/zfs/snapshot/rollback', body, 6 * 60_000);
  }

  @ApiOperation({ summary: 'Destroy a ZFS snapshot' })
  @Post('snapshot/destroy')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  destroySnapshot(@Body(zod(snapshotSchema)) body: z.infer<typeof snapshotSchema>) {
    return this.host.run('backup.zfs.snapshot.destroy', body.snapshot, `Deleted ZFS snapshot ${body.snapshot}`, '/v1/backup/zfs/snapshot/destroy', body, 3 * 60_000);
  }
}
