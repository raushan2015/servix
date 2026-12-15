// Author: RAUSHAN KUMAR CHAUDHARY
import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import type { HostTask, LvmOverview } from '@servix/types';
import { zod } from '../../../../core/http/zod-validation.pipe.js';
import { RequirePermission } from '../../../../core/rbac/rbac.js';
import { HostAgentClient } from '../../../../core/host-agent/host-agent.client.js';
import { RequireStepUp } from '../../../../core/auth/step-up.js';
import { HostActions } from '../../../../core/host-agent/host-actions.js';

const device = z.string().trim().regex(/^\/dev\/[A-Za-z0-9._/-]+$/).max(80).meta({ example: '/dev/sdb' });
const name = z.string().trim().regex(/^[A-Za-z0-9_][A-Za-z0-9_.+-]*$/).max(61).meta({ example: 'data' });
const bytes = z.number().int().min(4 * 1024 * 1024).nullable();

const group = z.object({ group: name });
const volume = group.extend({ volume: name });
const createGroupSchema = z.object({ name, devices: z.array(device).min(1).max(64) });
const deviceSchema = group.extend({ device });
const createVolumeSchema = group.extend({ name, sizeBytes: bytes.optional(), fsType: z.enum(['ext4', 'xfs', 'btrfs']).nullable().optional(), mountPoint: z.string().trim().max(200).optional() });
const extendVolumeSchema = volume.extend({ addBytes: bytes.optional() });
const mountSchema = volume.extend({ mountPoint: z.string().trim().max(200).optional() });
const snapshotSchema = volume.extend({ name: name.optional(), sizeBytes: bytes.optional() });

const lv = (b: { group: string; volume: string }) => `${b.group}/${b.volume}`;

/**
 * LVM volume groups and logical volumes (Backup & Recovery › Manage RAID).
 * Reads: server:read. Everything that erases drives or loses data also needs step-up.
 */
@ApiTags('Server Settings › Backup & Recovery')
@Controller('server/backup/lvm')
export class ServerLvmController {
  constructor(
    private readonly agent: HostAgentClient,
    private readonly host: HostActions,
  ) {}

  @ApiOperation({ summary: 'Get LVM volume groups and logical volumes' })
  @Get()
  @RequirePermission('server:read')
  overview() {
    return this.agent.get<LvmOverview>('/v1/backup/lvm', 90_000);
  }

  @ApiOperation({ summary: 'Install the LVM tools' })
  @Post('install')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  install() {
    return this.host.run<HostTask>('backup.lvm.install', 'lvm2', 'Started installing LVM', '/v1/backup/lvm/install', {});
  }

  @ApiOperation({ summary: 'Create a volume group' })
  @Post('group/create')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  createGroup(@Body(zod(createGroupSchema)) body: z.infer<typeof createGroupSchema>) {
    return this.host.run<{ name: string }>('backup.lvm.group.create', body.name, `Created volume group ${body.name} from ${body.devices.join(', ')}`, '/v1/backup/lvm/group/create', body, 5 * 60_000);
  }

  // A drive added to a group is erased: step-up.
  @ApiOperation({ summary: 'Add a drive to a volume group' })
  @Post('group/extend')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  extendGroup(@Body(zod(deviceSchema)) body: z.infer<typeof deviceSchema>) {
    return this.host.run('backup.lvm.group.extend', body.group, `Added ${body.device} to volume group ${body.group}`, '/v1/backup/lvm/group/extend', body, 4 * 60_000);
  }

  @ApiOperation({ summary: 'Remove a drive from a volume group' })
  @Post('group/reduce')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  reduceGroup(@Body(zod(deviceSchema)) body: z.infer<typeof deviceSchema>) {
    return this.host.run<HostTask>('backup.lvm.group.reduce', body.group, `Started removing ${body.device} from volume group ${body.group}`, '/v1/backup/lvm/group/reduce', body, 2 * 60_000);
  }

  @ApiOperation({ summary: 'Delete a volume group' })
  @Post('group/delete')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  deleteGroup(@Body(zod(group)) body: z.infer<typeof group>) {
    return this.host.run('backup.lvm.group.delete', body.group, `Deleted volume group ${body.group}`, '/v1/backup/lvm/group/delete', body, 3 * 60_000);
  }

  @ApiOperation({ summary: 'Create a logical volume' })
  @Post('volume/create')
  @HttpCode(200)
  @RequirePermission('server:manage')
  createVolume(@Body(zod(createVolumeSchema)) body: z.infer<typeof createVolumeSchema>) {
    return this.host.run<{ path: string; mountPoint: string | null }>('backup.lvm.volume.create', `${body.group}/${body.name}`, `Created logical volume ${body.group}/${body.name}`, '/v1/backup/lvm/volume/create', body, 15 * 60_000);
  }

  @ApiOperation({ summary: 'Grow a logical volume' })
  @Post('volume/extend')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  extendVolume(@Body(zod(extendVolumeSchema)) body: z.infer<typeof extendVolumeSchema>) {
    return this.host.run('backup.lvm.volume.extend', lv(body), `Made logical volume ${lv(body)} larger`, '/v1/backup/lvm/volume/extend', body, 12 * 60_000);
  }

  @ApiOperation({ summary: 'Mount a logical volume' })
  @Post('volume/mount')
  @HttpCode(200)
  @RequirePermission('server:manage')
  mount(@Body(zod(mountSchema)) body: z.infer<typeof mountSchema>) {
    return this.host.run<{ mountPoint: string }>('backup.lvm.volume.mount', lv(body), `Mounted logical volume ${lv(body)}`, '/v1/backup/lvm/volume/mount', body, 2 * 60_000);
  }

  @ApiOperation({ summary: 'Unmount a logical volume' })
  @Post('volume/unmount')
  @HttpCode(200)
  @RequirePermission('server:manage')
  unmount(@Body(zod(volume)) body: z.infer<typeof volume>) {
    return this.host.run('backup.lvm.volume.unmount', lv(body), `Unmounted logical volume ${lv(body)}`, '/v1/backup/lvm/volume/unmount', body, 2 * 60_000);
  }

  @ApiOperation({ summary: 'Delete a logical volume' })
  @Post('volume/delete')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  deleteVolume(@Body(zod(volume)) body: z.infer<typeof volume>) {
    return this.host.run('backup.lvm.volume.delete', lv(body), `Deleted logical volume ${lv(body)}`, '/v1/backup/lvm/volume/delete', body, 3 * 60_000);
  }

  @ApiOperation({ summary: 'Snapshot a logical volume' })
  @Post('volume/snapshot')
  @HttpCode(200)
  @RequirePermission('server:manage')
  snapshot(@Body(zod(snapshotSchema)) body: z.infer<typeof snapshotSchema>) {
    return this.host.run<{ name: string }>('backup.lvm.volume.snapshot', lv(body), `Took a snapshot of logical volume ${lv(body)}`, '/v1/backup/lvm/volume/snapshot', body, 3 * 60_000);
  }

  // Rolling back throws away every change since the snapshot: step-up.
  @ApiOperation({ summary: 'Roll a logical volume back to a snapshot' })
  @Post('volume/rollback')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  rollback(@Body(zod(volume)) body: z.infer<typeof volume>) {
    return this.host.run('backup.lvm.volume.rollback', lv(body), `Rolled back to the snapshot ${lv(body)}`, '/v1/backup/lvm/volume/rollback', body, 12 * 60_000);
  }
}
