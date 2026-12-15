// Author: RAUSHAN KUMAR CHAUDHARY
import { Body, Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  addNetworkDriveSchema,
  addSwapFileSchema,
  createPartitionSchema,
  driveAliasSchema,
  driveNameSchema,
  formatStorageSchema,
  mountPartitionSchema,
  networkDriveSchema,
  networkDriveTypeSchema,
  partitionLabelSchema,
  removeSwapSchema,
  smartTestSchema,
  storageDeviceSchema,
  storageDiskSchema,
  swappinessSchema,
  unmountPartitionSchema,
} from '@servix/validation';
import { z } from 'zod';
import { RequireStepUp } from '../../core/auth/step-up.js';
import { zod } from '../../core/http/zod-validation.pipe.js';
import { RequirePermission } from '../../core/rbac/rbac.js';
import { AddNetworkDriveCommand } from './commands/add-network-drive.command.js';
import { AddSwapFileCommand } from './commands/add-swap-file.command.js';
import { InstallNetworkDriveToolsCommand } from './commands/install-network-drive-tools.command.js';
import { MountNetworkDriveCommand } from './commands/mount-network-drive.command.js';
import { RemoveNetworkDriveCommand } from './commands/remove-network-drive.command.js';
import { UnmountNetworkDriveCommand } from './commands/unmount-network-drive.command.js';
import { NetworkDrivesQuery } from './queries/network-drives.query.js';
import { BenchmarkDriveCommand } from './commands/benchmark-drive.command.js';
import { CheckFilesystemCommand } from './commands/check-filesystem.command.js';
import { CreatePartitionCommand } from './commands/create-partition.command.js';
import { DeletePartitionCommand } from './commands/delete-partition.command.js';
import { FormatStorageCommand } from './commands/format-storage.command.js';
import { MountPartitionCommand } from './commands/mount-partition.command.js';
import { RemoveSwapCommand } from './commands/remove-swap.command.js';
import { RenameDriveCommand } from './commands/rename-drive.command.js';
import { RepairFilesystemCommand } from './commands/repair-filesystem.command.js';
import { RescanStorageCommand } from './commands/rescan-storage.command.js';
import { SetPartitionLabelCommand } from './commands/set-partition-label.command.js';
import { SetSwappinessCommand } from './commands/set-swappiness.command.js';
import { SmartSelfTestCommand } from './commands/smart-self-test.command.js';
import { UnmountPartitionCommand } from './commands/unmount-partition.command.js';
import { WipeDriveCommand } from './commands/wipe-drive.command.js';
import { FsInfoQuery } from './queries/fs-info.query.js';
import { GetDriveQuery } from './queries/get-drive.query.js';
import { MountContentsQuery } from './queries/mount-contents.query.js';
import { StorageOverviewQuery } from './queries/storage-overview.query.js';
import { SwapOverviewQuery } from './queries/swap-overview.query.js';

const deviceQuery = z.object({ device: z.string().regex(/^\/dev\/[A-Za-z0-9._/-]{1,60}$/, 'Invalid device').meta({ example: '/dev/sdb' }) });
const contentsQuery = z.object({ mountPoint: z.string().min(1).max(300), path: z.string().max(500).default('') });
const driveQuery = z.object({ fresh: z.enum(['0', '1']).default('0') });

/**
 * My Server › Storage (drives on the host). Reads: server:read. Changes:
 * server:manage (owner); anything that destroys or rewrites data on a disk
 * (partitions, format, wipe, repair) also needs step-up. System disks are
 * refused by the host agent whatever the caller.
 */
@ApiTags('Storage')
@Controller('server/storage')
export class ServerStorageController {
  constructor(
    private readonly overview: StorageOverviewQuery,
    private readonly drive: GetDriveQuery,
    private readonly fs: FsInfoQuery,
    private readonly contents: MountContentsQuery,
    private readonly rescanCmd: RescanStorageCommand,
    private readonly mountCmd: MountPartitionCommand,
    private readonly unmountCmd: UnmountPartitionCommand,
    private readonly createPartitionCmd: CreatePartitionCommand,
    private readonly deletePartitionCmd: DeletePartitionCommand,
    private readonly formatCmd: FormatStorageCommand,
    private readonly wipeCmd: WipeDriveCommand,
    private readonly labelCmd: SetPartitionLabelCommand,
    private readonly checkCmd: CheckFilesystemCommand,
    private readonly repairCmd: RepairFilesystemCommand,
    private readonly benchmarkCmd: BenchmarkDriveCommand,
    private readonly smartTestCmd: SmartSelfTestCommand,
    private readonly renameCmd: RenameDriveCommand,
    private readonly netDrivesQ: NetworkDrivesQuery,
    private readonly addNetDriveCmd: AddNetworkDriveCommand,
    private readonly mountNetDriveCmd: MountNetworkDriveCommand,
    private readonly unmountNetDriveCmd: UnmountNetworkDriveCommand,
    private readonly removeNetDriveCmd: RemoveNetworkDriveCommand,
    private readonly installNetDriveCmd: InstallNetworkDriveToolsCommand,
    private readonly swapQ: SwapOverviewQuery,
    private readonly addSwapCmd: AddSwapFileCommand,
    private readonly removeSwapCmd: RemoveSwapCommand,
    private readonly swappinessCmd: SetSwappinessCommand,
  ) {}

  // ── Reads ──
  @ApiOperation({ summary: 'List drives, partitions and totals' })
  @Get()
  @RequirePermission('server:read')
  list() {
    return this.overview.run();
  }

  // ── Network drives ──
  @ApiOperation({ summary: 'List network drives (NFS and SMB shares of other machines)' })
  @Get('network-drives')
  @RequirePermission('server:read')
  networkDrives() {
    return this.netDrivesQ.run();
  }

  @ApiOperation({ summary: 'Install the NFS or SMB client' })
  @Post('network-drives/install')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  installNetworkDriveTools(@Body(zod(networkDriveTypeSchema)) body: z.infer<typeof networkDriveTypeSchema>) {
    return this.installNetDriveCmd.execute(body);
  }

  // Saves a password on the server and changes what it mounts at start-up: step-up.
  @ApiOperation({ summary: 'Add a network drive and mount it at every boot' })
  @Post('network-drives/add')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  addNetworkDrive(@Body(zod(addNetworkDriveSchema)) body: z.infer<typeof addNetworkDriveSchema>) {
    return this.addNetDriveCmd.execute(body);
  }

  @ApiOperation({ summary: 'Mount a saved network drive' })
  @Post('network-drives/mount')
  @HttpCode(200)
  @RequirePermission('server:manage')
  mountNetworkDrive(@Body(zod(networkDriveSchema)) body: z.infer<typeof networkDriveSchema>) {
    return this.mountNetDriveCmd.execute(body);
  }

  @ApiOperation({ summary: 'Unmount a network drive (it stays saved)' })
  @Post('network-drives/unmount')
  @HttpCode(200)
  @RequirePermission('server:manage')
  unmountNetworkDrive(@Body(zod(networkDriveSchema)) body: z.infer<typeof networkDriveSchema>) {
    return this.unmountNetDriveCmd.execute(body);
  }

  @ApiOperation({ summary: 'Remove a network drive and its saved password' })
  @Post('network-drives/remove')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  removeNetworkDrive(@Body(zod(networkDriveSchema)) body: z.infer<typeof networkDriveSchema>) {
    return this.removeNetDriveCmd.execute(body);
  }

  // ── Swap ──
  @ApiOperation({ summary: 'Get swap areas, memory and swappiness' })
  @Get('swap')
  @RequirePermission('server:read')
  swap() {
    return this.swapQ.run();
  }

  @ApiOperation({ summary: 'Add a swap file' })
  @Post('swap/add')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  addSwap(@Body(zod(addSwapFileSchema)) body: z.infer<typeof addSwapFileSchema>) {
    return this.addSwapCmd.execute(body);
  }

  @ApiOperation({ summary: 'Remove a swap area' })
  @Post('swap/remove')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  removeSwap(@Body(zod(removeSwapSchema)) body: z.infer<typeof removeSwapSchema>) {
    return this.removeSwapCmd.execute(body);
  }

  @ApiOperation({ summary: 'Set swappiness' })
  @Post('swap/swappiness')
  @HttpCode(200)
  @RequirePermission('server:manage')
  swappiness(@Body(zod(swappinessSchema)) body: z.infer<typeof swappinessSchema>) {
    return this.swappinessCmd.execute(body);
  }

  @ApiOperation({ summary: 'Get a filesystem\'s size, use and inodes' })
  @Get('fs')
  @RequirePermission('server:read')
  fsInfo(@Query(zod(deviceQuery)) q: z.infer<typeof deviceQuery>) {
    return this.fs.run(q.device);
  }

  @ApiOperation({ summary: 'List the top-level entries of a mounted filesystem' })
  @Get('contents')
  @RequirePermission('server:read')
  mountContents(@Query(zod(contentsQuery)) q: z.infer<typeof contentsQuery>) {
    return this.contents.run(q.mountPoint, q.path);
  }

  @ApiOperation({ summary: 'Get a drive with its SMART report' })
  @Get('drives/:name')
  @RequirePermission('server:read')
  driveDetail(@Param('name', zod(driveNameSchema)) name: string, @Query(zod(driveQuery)) q: z.infer<typeof driveQuery>) {
    return this.drive.run(name, q.fresh === '1');
  }

  // ── Changes ──
  @ApiOperation({ summary: 'Look for new drives' })
  @Post('rescan')
  @HttpCode(200)
  @RequirePermission('server:manage')
  rescan() {
    return this.rescanCmd.execute();
  }

  @ApiOperation({ summary: 'Mount a filesystem under /mnt, /media or /srv' })
  @Post('mount')
  @HttpCode(200)
  @RequirePermission('server:manage')
  mount(@Body(zod(mountPartitionSchema)) body: z.infer<typeof mountPartitionSchema>) {
    return this.mountCmd.execute(body);
  }

  @ApiOperation({ summary: 'Unmount a filesystem' })
  @Post('unmount')
  @HttpCode(200)
  @RequirePermission('server:manage')
  unmount(@Body(zod(unmountPartitionSchema)) body: z.infer<typeof unmountPartitionSchema>) {
    return this.unmountCmd.execute(body);
  }

  @ApiOperation({ summary: 'Create a partition, optionally formatted' })
  @Post('partitions')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  createPartition(@Body(zod(createPartitionSchema)) body: z.infer<typeof createPartitionSchema>) {
    return this.createPartitionCmd.execute(body);
  }

  @ApiOperation({ summary: 'Delete a partition' })
  @Post('partitions/delete')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  deletePartition(@Body(zod(storageDeviceSchema)) body: z.infer<typeof storageDeviceSchema>) {
    return this.deletePartitionCmd.execute(body);
  }

  @ApiOperation({ summary: 'Format a partition or a whole drive' })
  @Post('format')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  format(@Body(zod(formatStorageSchema)) body: z.infer<typeof formatStorageSchema>) {
    return this.formatCmd.execute(body);
  }

  @ApiOperation({ summary: 'Wipe a drive\'s partition tables and signatures' })
  @Post('wipe')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  wipe(@Body(zod(storageDiskSchema)) body: z.infer<typeof storageDiskSchema>) {
    return this.wipeCmd.execute(body);
  }

  @ApiOperation({ summary: 'Rename a filesystem label' })
  @Post('label')
  @HttpCode(200)
  @RequirePermission('server:manage')
  label(@Body(zod(partitionLabelSchema)) body: z.infer<typeof partitionLabelSchema>) {
    return this.labelCmd.execute(body);
  }

  @ApiOperation({ summary: 'Check a filesystem (read only)' })
  @Post('check')
  @HttpCode(200)
  @RequirePermission('server:manage')
  check(@Body(zod(storageDeviceSchema)) body: z.infer<typeof storageDeviceSchema>) {
    return this.checkCmd.execute(body);
  }

  @ApiOperation({ summary: 'Repair a filesystem' })
  @Post('repair')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  repair(@Body(zod(storageDeviceSchema)) body: z.infer<typeof storageDeviceSchema>) {
    return this.repairCmd.execute(body);
  }

  @ApiOperation({ summary: 'Measure a drive\'s read and write speed' })
  @Post('benchmark')
  @HttpCode(200)
  @RequirePermission('server:manage')
  benchmark(@Body(zod(storageDiskSchema)) body: z.infer<typeof storageDiskSchema>) {
    return this.benchmarkCmd.execute(body);
  }

  @ApiOperation({ summary: 'Start a SMART self-test' })
  @Post('smart-test')
  @HttpCode(200)
  @RequirePermission('server:manage')
  smartTest(@Body(zod(smartTestSchema)) body: z.infer<typeof smartTestSchema>) {
    return this.smartTestCmd.execute(body);
  }

  @ApiOperation({ summary: 'Give a drive a friendly name' })
  @Post('alias')
  @HttpCode(200)
  @RequirePermission('server:manage')
  alias(@Body(zod(driveAliasSchema)) body: z.infer<typeof driveAliasSchema>) {
    return this.renameCmd.execute(body);
  }
}
