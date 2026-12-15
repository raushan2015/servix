// Author: RAUSHAN KUMAR CHAUDHARY
import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import type { BtrfsOverview, HostTask } from '@servix/types';
import { zod } from '../../../../core/http/zod-validation.pipe.js';
import { RequirePermission } from '../../../../core/rbac/rbac.js';
import { HostAgentClient } from '../../../../core/host-agent/host-agent.client.js';
import { RequireStepUp } from '../../../../core/auth/step-up.js';
import { HostActions } from '../../../../core/host-agent/host-actions.js';

const device = z.string().trim().regex(/^\/dev\/[A-Za-z0-9._/-]+$/).max(80).meta({ example: '/dev/sdb' });
const label = z.string().trim().regex(/^[A-Za-z0-9][A-Za-z0-9_.-]*$/).meta({ example: 'data' }).max(61);
const profile = z.enum(['single', 'raid0', 'raid1', 'raid1c3', 'raid10', 'raid5', 'raid6']);
const subPath = z.string().trim().regex(/^[A-Za-z0-9._@+-]+(\/[A-Za-z0-9._@+-]+)*$/).max(200).meta({ example: '@home' });
const mountPoint = z.string().trim().max(200).optional();

/** `name` is only what the activity log calls the volume. */
const volume = z.object({ uuid: z.uuid(), name: z.string().trim().max(80).optional() });
const createSchema = z.object({ label, profile, devices: z.array(device).min(1).max(64), mountPoint });
const mountSchema = volume.extend({ mountPoint });
const scrubSchema = volume.extend({ stop: z.boolean().optional() });
const balanceSchema = volume.extend({ profile: profile.optional() });
const addDeviceSchema = volume.extend({ device });
const removeDeviceSchema = volume.extend({ device: z.union([device, z.literal('missing')]) });
const replaceSchema = volume.extend({ device, target: device.optional(), devid: z.number().int().positive().optional() });
const subvolumeSchema = volume.extend({ path: subPath });
const snapshotSchema = volume.extend({ source: subPath.optional(), path: subPath.optional(), readOnly: z.boolean().optional() });

const called = (b: { uuid: string; name?: string }) => b.name || b.uuid.slice(0, 8);

/**
 * Btrfs volumes, subvolumes and snapshots (Backup & Recovery › Manage RAID).
 * Reads: server:read. Everything that erases drives or loses data also needs step-up.
 */
@ApiTags('Server Settings › Backup & Recovery')
@Controller('server/backup/btrfs')
export class ServerBtrfsController {
  constructor(
    private readonly agent: HostAgentClient,
    private readonly host: HostActions,
  ) {}

  @ApiOperation({ summary: 'Get Btrfs filesystems, devices and subvolumes' })
  @Get()
  @RequirePermission('server:read')
  overview() {
    return this.agent.get<BtrfsOverview>('/v1/backup/btrfs', 90_000);
  }

  @ApiOperation({ summary: 'Install the Btrfs tools' })
  @Post('install')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  install() {
    return this.host.run<HostTask>('backup.btrfs.install', 'btrfs', 'Started installing the Btrfs tools', '/v1/backup/btrfs/install', {});
  }

  @ApiOperation({ summary: 'Create a Btrfs filesystem' })
  @Post('create')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  create(@Body(zod(createSchema)) body: z.infer<typeof createSchema>) {
    return this.host.run<{ uuid: string; mountPoint: string }>('backup.btrfs.create', body.label, `Built Btrfs volume ${body.label} (${body.profile}) from ${body.devices.join(', ')}`, '/v1/backup/btrfs/create', body, 8 * 60_000);
  }

  @ApiOperation({ summary: 'Mount a Btrfs filesystem' })
  @Post('mount')
  @HttpCode(200)
  @RequirePermission('server:manage')
  mount(@Body(zod(mountSchema)) body: z.infer<typeof mountSchema>) {
    return this.host.run<{ mountPoint: string }>('backup.btrfs.mount', called(body), `Mounted Btrfs volume ${called(body)}`, '/v1/backup/btrfs/mount', body, 2 * 60_000);
  }

  @ApiOperation({ summary: 'Unmount a Btrfs filesystem' })
  @Post('unmount')
  @HttpCode(200)
  @RequirePermission('server:manage')
  unmount(@Body(zod(volume)) body: z.infer<typeof volume>) {
    return this.host.run('backup.btrfs.unmount', called(body), `Unmounted Btrfs volume ${called(body)}`, '/v1/backup/btrfs/unmount', body, 2 * 60_000);
  }

  @ApiOperation({ summary: 'Delete a Btrfs filesystem' })
  @Post('delete')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  delete(@Body(zod(volume)) body: z.infer<typeof volume>) {
    return this.host.run('backup.btrfs.delete', called(body), `Deleted Btrfs volume ${called(body)}`, '/v1/backup/btrfs/delete', body, 5 * 60_000);
  }

  @ApiOperation({ summary: 'Scrub a Btrfs filesystem' })
  @Post('scrub')
  @HttpCode(200)
  @RequirePermission('server:manage')
  scrub(@Body(zod(scrubSchema)) body: z.infer<typeof scrubSchema>) {
    return this.host.run('backup.btrfs.scrub', called(body), `${body.stop ? 'Stopped the' : 'Started a'} scrub of Btrfs volume ${called(body)}`, '/v1/backup/btrfs/scrub', body, 2 * 60_000);
  }

  @ApiOperation({ summary: 'Balance a Btrfs filesystem' })
  @Post('balance')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  balance(@Body(zod(balanceSchema)) body: z.infer<typeof balanceSchema>) {
    return this.host.run<HostTask>('backup.btrfs.balance', called(body), body.profile ? `Started converting Btrfs volume ${called(body)} to ${body.profile}` : `Started balancing Btrfs volume ${called(body)}`, '/v1/backup/btrfs/balance', body, 2 * 60_000);
  }

  // A drive added to a volume is erased: step-up.
  @ApiOperation({ summary: 'Add a device to a Btrfs filesystem' })
  @Post('device/add')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  addDevice(@Body(zod(addDeviceSchema)) body: z.infer<typeof addDeviceSchema>) {
    return this.host.run('backup.btrfs.device.add', called(body), `Added ${body.device} to Btrfs volume ${called(body)}`, '/v1/backup/btrfs/device/add', body, 4 * 60_000);
  }

  @ApiOperation({ summary: 'Remove a device from a Btrfs filesystem' })
  @Post('device/remove')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  removeDevice(@Body(zod(removeDeviceSchema)) body: z.infer<typeof removeDeviceSchema>) {
    return this.host.run<HostTask>('backup.btrfs.device.remove', called(body), `Started removing ${body.device === 'missing' ? 'the missing drive' : body.device} from Btrfs volume ${called(body)}`, '/v1/backup/btrfs/device/remove', body, 2 * 60_000);
  }

  @ApiOperation({ summary: 'Replace a device in a Btrfs filesystem' })
  @Post('device/replace')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  replaceDevice(@Body(zod(replaceSchema)) body: z.infer<typeof replaceSchema>) {
    return this.host.run<HostTask>('backup.btrfs.device.replace', called(body), `Started replacing ${body.target ?? `drive ${body.devid ?? '?'}`} with ${body.device} in Btrfs volume ${called(body)}`, '/v1/backup/btrfs/device/replace', body, 3 * 60_000);
  }

  @ApiOperation({ summary: 'Create a Btrfs subvolume' })
  @Post('subvolume/create')
  @HttpCode(200)
  @RequirePermission('server:manage')
  createSubvolume(@Body(zod(subvolumeSchema)) body: z.infer<typeof subvolumeSchema>) {
    return this.host.run('backup.btrfs.subvolume.create', called(body), `Created subvolume ${body.path} on Btrfs volume ${called(body)}`, '/v1/backup/btrfs/subvolume/create', body, 2 * 60_000);
  }

  @ApiOperation({ summary: 'Snapshot a Btrfs subvolume' })
  @Post('subvolume/snapshot')
  @HttpCode(200)
  @RequirePermission('server:manage')
  snapshot(@Body(zod(snapshotSchema)) body: z.infer<typeof snapshotSchema>) {
    return this.host.run<{ path: string }>('backup.btrfs.subvolume.snapshot', called(body), `Took a snapshot of ${body.source ?? 'the top level'} on Btrfs volume ${called(body)}`, '/v1/backup/btrfs/subvolume/snapshot', body, 2 * 60_000);
  }

  @ApiOperation({ summary: 'Delete a Btrfs subvolume' })
  @Post('subvolume/delete')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  deleteSubvolume(@Body(zod(subvolumeSchema)) body: z.infer<typeof subvolumeSchema>) {
    return this.host.run('backup.btrfs.subvolume.delete', called(body), `Deleted subvolume ${body.path} from Btrfs volume ${called(body)}`, '/v1/backup/btrfs/subvolume/delete', body, 3 * 60_000);
  }
}
